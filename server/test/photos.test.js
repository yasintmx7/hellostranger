import { test } from 'node:test';
import assert from 'node:assert/strict';
import { io as connect } from 'socket.io-client';
import { createChatServer } from '../src/server.js';

const once = (socket, event) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => { socket.off(event, handler); reject(new Error('Timeout: ' + event)); }, 3000);
  function handler(value) { clearTimeout(timer); resolve(value); }
  socket.once(event, handler);
});
const request = (socket, event, payload) => socket.timeout(3000).emitWithAck(event, payload);
const pause = () => new Promise(resolve => setTimeout(resolve, 100));

test('three-person photo signaling requires unanimous consent and stays in the room', async t => {
  const chat = createChatServer();
  await new Promise(resolve => chat.httpServer.listen(0, '127.0.0.1', resolve));
  const clients = [];
  t.after(async () => { clients.forEach(s => s.disconnect()); await chat.close(); });
  for (let i = 0; i < 4; i++) {
    const socket = connect('http://127.0.0.1:' + chat.httpServer.address().port, { transports: ['websocket'], forceNew: true, reconnection: false });
    clients.push(socket);
    await once(socket, 'connect');
  }
  const group = clients.slice(0, 3);
  const outsider = clients[3];
  const matchPromises = group.map(socket => once(socket, 'match:found'));
  const cap = ['audio/webm;codecs=opus'];
  for (const socket of group) await request(socket, 'match:join', { adultConfirmed: true, groupSize: 3, capabilities: { recordingTypes: cap, playbackTypes: cap } });
  const matches = await Promise.all(matchPromises);
  const sessionId = matches[0].sessionId;
  assert.ok(matches.every(m => m.sessionId === sessionId && m.peers.length === 2 && !m.peers.includes(m.self)));
  const order = matches.map((m, i) => ({ ...m, socket: group[i] })).sort((a, b) => a.self.localeCompare(b.self));
  const [a, b, c] = order;
  let unsolicited = 0;
  let leaked = 0;
  const countSignal = () => unsolicited++;
  b.socket.on('photo:signal', countSignal);
  outsider.on('photo:signal', () => leaked++);
  outsider.on('photo:status', () => leaked++);
  const description = { type: 'offer', sdp: 'v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\n' };
  a.socket.emit('photo:signal', { sessionId, target: b.self, key: 'fake', description });
  await request(a.socket, 'photo:enable', { sessionId, enabled: true });
  await request(b.socket, 'photo:enable', { sessionId, enabled: true });
  await pause();
  assert.equal(unsolicited, 0);
  assert.equal(chat.io.sockets.sockets.get(a.socket.id).data.photoKey, null);
  const consent = group.map(socket => once(socket, 'photo:status'));
  await request(c.socket, 'photo:enable', { sessionId, enabled: true });
  const statuses = await Promise.all(consent);
  const key = statuses[0].key;
  assert.ok(key && statuses.every(s => s.key === key && s.enabledCount === 3));
  outsider.emit('photo:signal', { sessionId, target: b.self, key, description });
  await pause();
  assert.equal(unsolicited, 0);
  b.socket.off('photo:signal', countSignal);
  const forwarded = once(b.socket, 'photo:signal');
  a.socket.emit('photo:signal', { sessionId, target: b.self, key, description });
  assert.deepEqual(await forwarded, { sessionId, key, sender: a.self, description });
  const changed = group.map(socket => once(socket, 'photo:status'));
  await request(c.socket, 'photo:enable', { sessionId, enabled: false });
  assert.ok((await Promise.all(changed)).every(s => s.key === null));
  b.socket.on('photo:signal', countSignal);
  a.socket.emit('photo:signal', { sessionId, key, target: b.self, description });
  await pause();
  assert.equal(unsolicited, 0);
  assert.equal(leaked, 0);
  const reopened = group.map(socket => once(socket, 'photo:status'));
  await request(c.socket, 'photo:enable', { sessionId, enabled: true });
  assert.ok((await Promise.all(reopened)).every(s => s.key && s.key !== key));
  await request(a.socket, 'match:end', { sessionId });
  assert.ok(group.every(socket => !chat.io.sockets.sockets.get(socket.id).data.photoKey));
});
