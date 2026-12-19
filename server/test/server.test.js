import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { io as connectClient } from 'socket.io-client';
import { createChatServer } from '../src/server.js';
import { MAX_AUDIO_BYTES, takeAttempt } from '../src/limits.js';
import { inspectAudio } from '../src/audio.js';

const webm = await readFile(new URL('./fixtures/short.webm', import.meta.url));
const mp4 = await readFile(new URL('./fixtures/short.mp4', import.meta.url));
const longAudio = await readFile(new URL('./fixtures/over-60-seconds.webm', import.meta.url));
const video = await readFile(new URL('./fixtures/with-video.webm', import.meta.url));
const webmCaps = {
  recordingTypes: ['audio/webm;codecs=opus'],
  playbackTypes: ['audio/webm;codecs=opus'],
};
const mp4Caps = { recordingTypes: ['audio/mp4'], playbackTypes: ['audio/mp4'] };
const joinPayload = (capabilities = webmCaps) => ({ adultConfirmed: true, capabilities });
const once = (socket, event, timeout = 4000) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`Timed out waiting for ${event}`));
    }, timeout);
    const handler = (payload) => {
      clearTimeout(timer);
      resolve(payload);
    };
    socket.once(event, handler);
  });
const emit = (socket, event, payload) =>
  new Promise((resolve, reject) => {
    socket
      .timeout(12_000)
      .emit(event, payload, (error, result) => (error ? reject(error) : resolve(result)));
  });

async function setup(t, options = {}) {
  const reports = [];
  const chat = createChatServer({
    deliveryTimeout: 350,
    logger: { warn: (line) => reports.push(JSON.parse(line)) },
    ...options,
  });
  await new Promise((resolve) => chat.httpServer.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${chat.httpServer.address().port}`;
  const clients = [];
  t.after(async () => {
    clients.forEach((socket) => socket.disconnect());
    await chat.close();
  });
  async function connect(extra = {}) {
    const socket = connectClient(url, {
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
      ...extra,
    });
    clients.push(socket);
    await once(socket, 'connect');
    return socket;
  }
  return { chat, url, reports, connect, clients };
}

async function pair(a, b, capabilities = webmCaps) {
  const matchA = once(a, 'match:found');
  const matchB = once(b, 'match:found');
  assert.equal((await emit(a, 'match:join', joinPayload(capabilities))).ok, true);
  assert.equal((await emit(b, 'match:join', joinPayload(capabilities))).ok, true);
  const [first, second] = await Promise.all([matchA, matchB]);
  assert.equal(first.sessionId, second.sessionId);
  return first.sessionId;
}
function clip(sessionId, overrides = {}) {
  return {
    id: randomUUID(),
    sessionId,
    audio: webm,
    mimeType: 'audio/webm;codecs=opus',
    durationMs: 4500,
    ...overrides,
  };
}

test('sliding windows expire old attempts without a boundary burst', () => {
  const times = [];
  for (let index = 0; index < 10; index++)
    assert.equal(takeAttempt(times, 10, 1000 + index).ok, true);
  assert.equal(takeAttempt(times, 10, 60_999).ok, false);
  assert.equal(takeAttempt(times, 10, 61_000).ok, true);
  assert.equal(times.length, 10);
});

test('age gate, one-person queue, no self match, compatible private pairing and live count', async (t) => {
  const { chat, connect } = await setup(t);
  const a = await connect();
  assert.equal(
    (await emit(a, 'match:join', { ...joinPayload(), adultConfirmed: false })).code,
    'AGE_REQUIRED',
  );
  assert.equal(chat.waiting.size, 0);
  assert.equal((await emit(a, 'match:join', joinPayload())).state, 'waiting');
  assert.equal((await emit(a, 'match:join', joinPayload())).state, 'waiting');
  assert.equal(chat.waiting.size, 1);
  assert.equal(chat.io.sockets.sockets.get(a.id).data.peerId, undefined);
  const b = await connect();
  const found = once(a, 'match:found');
  await emit(b, 'match:join', joinPayload());
  const match = await found;
  assert.ok(match.sessionId);
  assert.equal(chat.waiting.size, 0);
  assert.equal(chat.io.sockets.sockets.get(a.id).data.peerId, b.id);
  const count = once(a, 'online:count');
  const c = await connect();
  assert.equal(await count, 3);
  const nextCount = once(a, 'online:count');
  c.disconnect();
  assert.equal(await nextCount, 2);
  assert.equal(chat.io.sockets.adapter.rooms.get(`chat:${match.sessionId}`).size, 2);
});

test('binary relay reaches only the matched peer, waits for receipt and deduplicates', async (t) => {
  const { connect } = await setup(t);
  const a = await connect();
  const b = await connect();
  const outsider = await connect();
  const sessionId = await pair(a, b);
  let outsiderMessages = 0;
  let partnerMessages = 0;
  outsider.on('voice:receive', () => outsiderMessages++);
  b.on('voice:receive', (message, receipt) => {
    partnerMessages++;
    assert.equal(message.sessionId, sessionId);
    assert.deepEqual(message.audio, webm);
    assert.ok(message.durationMs > 4000);
    receipt({ ok: true });
  });
  const message = clip(sessionId);
  assert.equal((await emit(a, 'voice:send', message)).ok, true);
  assert.equal((await emit(a, 'voice:send', message)).ok, true);
  assert.equal(partnerMessages, 1);
  assert.equal(outsiderMessages, 0);
  const recording = once(b, 'recording');
  a.emit('recording', { sessionId, active: true });
  assert.deepEqual(await recording, { sessionId, active: true });
});

test('actual audio is inspected: WebM/AAC accepted, video/corrupt/long clips rejected', async (t) => {
  assert.ok((await inspectAudio(webm, 'audio/webm;codecs=opus')) > 4000);
  assert.ok((await inspectAudio(mp4, 'audio/mp4')) > 100);
  await assert.rejects(inspectAudio(longAudio, 'audio/webm;codecs=opus'), /60 seconds/);
  await assert.rejects(inspectAudio(video, 'audio/webm;codecs=opus'), /Only Opus or AAC/);
  await assert.rejects(
    inspectAudio(Buffer.from('not audio'), 'audio/webm;codecs=opus'),
    /could not be read/,
  );
  await assert.rejects(inspectAudio(webm, 'audio/mp4'), /format does not match/);
  const { connect } = await setup(t);
  const a = await connect();
  const b = await connect();
  const sessionId = await pair(a, b);
  for (const invalid of [
    { audio: Buffer.alloc(MAX_AUDIO_BYTES + 1) },
    { durationMs: 60_001 },
    { durationMs: -1 },
    { audio: 'a text message' },
    { mimeType: 'text/plain' },
    { id: 'invalid-id' },
  ])
    assert.equal((await emit(a, 'voice:send', clip(sessionId, invalid))).code, 'INVALID_CLIP');
  assert.equal(
    (await emit(a, 'voice:send', clip(sessionId, { audio: longAudio, durationMs: 1000 }))).code,
    'INVALID_AUDIO',
  );
});

test('MP4 fallback is negotiated and relayed as binary', async (t) => {
  const { connect } = await setup(t);
  const a = await connect();
  const b = await connect();
  const sessionId = await pair(a, b, mp4Caps);
  b.on('voice:receive', (message, receipt) => {
    assert.equal(message.mimeType, 'audio/mp4');
    receipt({ ok: true });
  });
  assert.equal(
    (
      await emit(
        a,
        'voice:send',
        clip(sessionId, { audio: mp4, mimeType: 'audio/mp4', durationMs: 650 }),
      )
    ).ok,
    true,
  );
});

test('incompatible clients wait; a compatible arrival pairs without matching self', async (t) => {
  const { chat, connect } = await setup(t);
  const a = await connect();
  const b = await connect();
  const c = await connect();
  await emit(a, 'match:join', joinPayload(webmCaps));
  assert.equal((await emit(b, 'match:join', joinPayload(mp4Caps))).state, 'waiting');
  assert.equal(chat.waiting.size, 2);
  const match = once(a, 'match:found');
  await emit(c, 'match:join', joinPayload(webmCaps));
  await match;
  assert.equal(chat.waiting.size, 1);
  assert.ok(chat.waiting.has(b.id));
});

test('Next dissolves both peers, rematches, and rejects all stale-session events', async (t) => {
  const { chat, connect } = await setup(t);
  const a = await connect();
  const b = await connect();
  const c = await connect();
  const oldSession = await pair(a, b);
  await emit(c, 'match:join', joinPayload());
  const left = once(b, 'session:ended');
  const found = once(c, 'match:found');
  assert.equal((await emit(a, 'match:next', { ...joinPayload(), sessionId: oldSession })).ok, true);
  assert.equal((await left).reason, 'next');
  const newSession = (await found).sessionId;
  assert.notEqual(newSession, oldSession);
  assert.equal((await emit(a, 'voice:send', clip(oldSession))).code, 'STALE_SESSION');
  assert.equal((await emit(a, 'match:end', { sessionId: oldSession })).code, 'STALE_SESSION');
  assert.equal(
    (await emit(a, 'match:next', { ...joinPayload(), sessionId: oldSession })).code,
    'STALE_SESSION',
  );
  assert.equal(
    (await emit(a, 'report', { sessionId: oldSession, reason: 'hate' })).code,
    'INVALID_REPORT',
  );
  assert.equal(chat.io.sockets.sockets.get(a.id).data.sessionId, newSession);
});

test('disconnect clears queued users and ends their matched partner cleanly', async (t) => {
  const { chat, connect } = await setup(t);
  const a = await connect();
  const b = await connect();
  const c = await connect();
  await emit(a, 'match:join', joinPayload());
  const disconnected = once(chat.io.sockets.sockets.get(a.id), 'disconnect');
  a.disconnect();
  await disconnected;
  assert.equal(chat.waiting.size, 0);
  const sessionId = await pair(b, c);
  const left = once(b, 'session:ended');
  c.disconnect();
  assert.deepEqual(await left, { sessionId, reason: 'disconnected' });
  assert.equal(chat.io.sockets.sockets.get(b.id).data.sessionId, null);
});

test('report logs a fixed reason and both socket IDs, then ends both sides', async (t) => {
  const { chat, reports, connect } = await setup(t);
  const a = await connect();
  const b = await connect();
  const sessionId = await pair(a, b);
  assert.equal(
    (await emit(a, 'report', { sessionId, reason: 'arbitrary text' })).code,
    'INVALID_REPORT',
  );
  const left = once(b, 'session:ended');
  assert.equal((await emit(a, 'report', { sessionId, reason: 'harassment' })).ok, true);
  assert.equal((await left).reason, 'reported');
  assert.equal(reports.length, 1);
  assert.equal(reports[0].reporterSocketId, a.id);
  assert.equal(reports[0].reportedSocketId, b.id);
  assert.equal(reports[0].reason, 'harassment');
  assert.deepEqual(Object.keys(reports[0]).sort(), [
    'at',
    'event',
    'reason',
    'reportedSocketId',
    'reporterSocketId',
  ]);
  assert.equal(chat.io.sockets.sockets.get(a.id).data.sessionId, null);
  assert.equal(chat.io.sockets.sockets.get(b.id).data.sessionId, null);
});

test('match quota is shared by IP across reconnects and ignores untrusted forwarded headers', async (t) => {
  const { connect } = await setup(t);
  const a = await connect();
  for (let index = 0; index < 10; index++) {
    assert.equal((await emit(a, 'match:join', joinPayload())).ok, true);
    await emit(a, 'match:end', {});
  }
  const limited = await emit(a, 'match:join', joinPayload());
  assert.equal(limited.code, 'MATCH_LIMIT');
  assert.ok(limited.retryAfterMs > 0 && limited.retryAfterMs <= 60_000);
  a.disconnect();
  const b = await connect({ extraHeaders: { 'X-Forwarded-For': '8.8.8.8' } });
  assert.equal((await emit(b, 'match:join', joinPayload())).code, 'MATCH_LIMIT');
});

test('voice quota limits 10 attempts and survives Next on the same socket', async (t) => {
  const { connect } = await setup(t);
  const a = await connect();
  const b = await connect();
  const c = await connect();
  const sessionId = await pair(a, b);
  b.on('voice:receive', (_message, receipt) => receipt({ ok: true }));
  for (let index = 0; index < 10; index++)
    assert.equal((await emit(a, 'voice:send', clip(sessionId))).ok, true);
  assert.equal((await emit(a, 'voice:send', clip(sessionId))).code, 'VOICE_LIMIT');
  await emit(c, 'match:join', joinPayload());
  const match = once(a, 'match:found');
  await emit(a, 'match:next', { ...joinPayload(), sessionId });
  const newSession = (await match).sessionId;
  assert.equal((await emit(a, 'voice:send', clip(newSession))).code, 'VOICE_LIMIT');
});

test('missing delivery acknowledgement reports failure and retry can succeed', async (t) => {
  const { connect } = await setup(t);
  const a = await connect();
  const b = await connect();
  const sessionId = await pair(a, b);
  const message = clip(sessionId);
  assert.equal((await emit(a, 'voice:send', message)).code, 'DELIVERY_FAILED');
  b.on('voice:receive', (_message, receipt) => receipt({ ok: true }));
  assert.equal((await emit(a, 'voice:send', message)).ok, true);
});

test('a full 500 KiB binary clip works with both WebSocket and polling transports', async (t) => {
  const paddingBytes = MAX_AUDIO_BYTES - webm.length - 4;
  // WebM permits a Void element for padding. No extra audio duration is added.
  const voidHeader = Buffer.from([
    0xec,
    0x20 | (paddingBytes >> 16),
    (paddingBytes >> 8) & 255,
    paddingBytes & 255,
  ]);
  const paddedAudio = Buffer.concat([webm, voidHeader, Buffer.alloc(paddingBytes)]);
  assert.equal(paddedAudio.length, MAX_AUDIO_BYTES);
  const { connect } = await setup(t);
  for (const transport of ['websocket', 'polling']) {
    const a = await connect({ transports: [transport] });
    const b = await connect({ transports: [transport] });
    const sessionId = await pair(a, b);
    b.on('voice:receive', (message, receipt) => {
      assert.equal(message.audio.length, MAX_AUDIO_BYTES);
      receipt({ ok: true });
    });
    assert.equal((await emit(a, 'voice:send', clip(sessionId, { audio: paddedAudio }))).ok, true);
    a.disconnect();
    b.disconnect();
  }
});

test('disallowed browser origins are rejected on WebSocket and polling handshakes', async (t) => {
  const { url, clients } = await setup(t);
  for (const transport of ['websocket', 'polling']) {
    const socket = connectClient(url, {
      transports: [transport],
      reconnection: false,
      forceNew: true,
      extraHeaders: { Origin: 'https://not-allowed.example' },
    });
    clients.push(socket);
    await once(socket, 'connect_error');
    assert.equal(socket.connected, false);
    socket.disconnect();
  }
});
