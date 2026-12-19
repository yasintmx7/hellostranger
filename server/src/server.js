import express from 'express';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import proxyaddr from 'proxy-addr';
import { Server } from 'socket.io';
import { inspectAudio } from './audio.js';
import {
  AUDIO_TYPES,
  MAX_AUDIO_BYTES,
  MAX_DURATION_MS,
  REPORT_REASONS,
  takeAttempt,
} from './limits.js';

const failure = (code, message, extra = {}) => ({ ok: false, code, message, ...extra });
const respond = (callback, payload) => {
  if (typeof callback === 'function') callback(payload);
};

export function createChatServer({
  origins = ['http://localhost:5173'],
  proxyHops = 0,
  logger = console,
  deliveryTimeout = 8000,
} = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.get('/health', (_request, response) => response.json({ ok: true }));
  const httpServer = createServer(app);
  const allowed = (origin) => !origin || origins.includes(origin);
  const io = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => callback(null, allowed(origin)),
      methods: ['GET', 'POST'],
    },
    // CORS alone doesn't protect WebSocket handshakes. Check both transports.
    allowRequest: (request, callback) => callback(null, allowed(request.headers.origin)),
    // Includes room for base64 expansion if Socket.IO falls back to polling.
    maxHttpBufferSize: 800 * 1024,
    perMessageDeflate: false,
    connectionStateRecovery: undefined, // Never replay audio after a reconnect.
  });
  const waiting = new Set();
  const ipAttempts = new Map();

  // Expire IP rate-limit entries without keeping an unbounded history.
  const cleanup = setInterval(() => {
    for (const [ip, times] of ipAttempts) {
      if (!times.length || times.at(-1) < Date.now() - 60_000) ipAttempts.delete(ip);
    }
  }, 60_000);
  cleanup.unref();

  const peerOf = (socket, sessionId) => {
    if (!sessionId || socket.data.sessionId !== sessionId) return null;
    const peer = io.sockets.sockets.get(socket.data.peerId);
    return peer?.connected && peer.data.sessionId === sessionId && peer.data.peerId === socket.id
      ? peer
      : null;
  };

  function reset(socket) {
    waiting.delete(socket.id);
    clearTimeout(socket.data.recordingTimer);
    if (socket.data.sessionId) socket.leave(`chat:${socket.data.sessionId}`);
    socket.data.sessionId = null;
    socket.data.peerId = null;
    socket.data.recordingMimeType = null;
    socket.data.deliveries?.clear();
  }

  function endChat(socket, reason) {
    const sessionId = socket.data.sessionId;
    const peer = peerOf(socket, sessionId);
    reset(socket);
    if (peer) {
      reset(peer);
      peer.emit('session:ended', { sessionId, reason });
    }
    return peer;
  }

  // Choose a recorder format that the *other* browser knows how to play.
  function formatsFor(a, b) {
    return a.recordingTypes.find((type) => b.playbackTypes.includes(type));
  }

  function enqueue(socket, payload, callback) {
    if (payload?.adultConfirmed !== true)
      return respond(callback, failure('AGE_REQUIRED', 'Please confirm that you are 18 or older.'));
    const caps = payload.capabilities;
    if (!caps || !Array.isArray(caps.recordingTypes) || !Array.isArray(caps.playbackTypes)) {
      return respond(
        callback,
        failure('UNSUPPORTED', 'Please use an up-to-date browser with voice recording support.'),
      );
    }
    const capabilities = {
      recordingTypes: AUDIO_TYPES.filter((type) => caps.recordingTypes.includes(type)),
      playbackTypes: AUDIO_TYPES.filter((type) => caps.playbackTypes.includes(type)),
    };
    if (!capabilities.recordingTypes.length || !capabilities.playbackTypes.length) {
      return respond(
        callback,
        failure('UNSUPPORTED', 'Your browser cannot record or play a supported audio format.'),
      );
    }
    if (socket.data.sessionId)
      return respond(callback, failure('ALREADY_MATCHED', 'You are already in a conversation.'));
    if (waiting.has(socket.id)) return respond(callback, { ok: true, state: 'waiting' });
    const times = ipAttempts.get(socket.data.ip) ?? [];
    ipAttempts.set(socket.data.ip, times);
    const quota = takeAttempt(times, 10);
    if (!quota.ok)
      return respond(
        callback,
        failure('MATCH_LIMIT', 'You have tried 10 matches. Take a short break.', quota),
      );
    socket.data.capabilities = capabilities;
    const candidates = [...waiting]
      .map((id) => io.sockets.sockets.get(id))
      .filter(
        (peer) =>
          peer?.connected &&
          peer.id !== socket.id &&
          !peer.data.sessionId &&
          formatsFor(capabilities, peer.data.capabilities) &&
          formatsFor(peer.data.capabilities, capabilities),
      );
    const peer = candidates[Math.floor(Math.random() * candidates.length)];
    if (!peer) {
      waiting.add(socket.id);
      socket.emit('match:waiting');
      return respond(callback, { ok: true, state: 'waiting' });
    }
    waiting.delete(peer.id);
    const sessionId = randomUUID();
    for (const [current, other] of [
      [socket, peer],
      [peer, socket],
    ]) {
      current.data.sessionId = sessionId;
      current.data.peerId = other.id;
      current.data.recordingMimeType = formatsFor(
        current.data.capabilities,
        other.data.capabilities,
      );
      current.join(`chat:${sessionId}`);
      current.emit('match:found', { sessionId, recordingMimeType: current.data.recordingMimeType });
    }
    respond(callback, { ok: true, state: 'matched' });
  }

  io.on('connection', (socket) => {
    socket.data.ip = proxyaddr(socket.request, (_address, hop) => hop < proxyHops);
    socket.data.voiceAttempts = [];
    socket.data.eventAttempts = [];
    socket.data.deliveries = new Map(); // IDs only: no audio cache or message history.
    io.emit('online:count', io.sockets.sockets.size);

    socket.use(([event, ...args], next) => {
      // Always allow an exit, even while the general event limit is reached.
      if (event === 'match:end' || event === 'report') return next();
      if (takeAttempt(socket.data.eventAttempts, 180).ok) return next();
      respond(args.at(-1), failure('EVENT_LIMIT', 'Too many actions. Please wait a minute.'));
    });

    socket.on('match:join', (payload, callback) => enqueue(socket, payload, callback));
    socket.on('match:next', (payload, callback) => {
      if (!peerOf(socket, payload?.sessionId))
        return respond(callback, failure('STALE_SESSION', 'That conversation has ended.'));
      endChat(socket, 'next');
      enqueue(socket, payload, callback);
    });
    socket.on('match:end', (payload, callback) => {
      if (socket.data.sessionId && payload?.sessionId !== socket.data.sessionId) {
        return respond(callback, failure('STALE_SESSION', 'That conversation has ended.'));
      }
      endChat(socket, 'ended');
      respond(callback, { ok: true });
    });

    socket.on('recording', (payload) => {
      const peer = peerOf(socket, payload?.sessionId);
      if (!peer || typeof payload.active !== 'boolean') return;
      clearTimeout(socket.data.recordingTimer);
      peer.emit('recording', { sessionId: payload.sessionId, active: payload.active });
      if (payload.active) {
        socket.data.recordingTimer = setTimeout(() => {
          peerOf(socket, payload.sessionId)?.emit('recording', {
            sessionId: payload.sessionId,
            active: false,
          });
        }, MAX_DURATION_MS + 1000);
      }
    });

    socket.on('voice:send', async (payload, callback) => {
      const peer = peerOf(socket, payload?.sessionId);
      if (!peer)
        return respond(callback, failure('STALE_SESSION', 'That stranger is no longer connected.'));
      const { id, sessionId, audio, mimeType, durationMs } = payload;
      if (
        typeof id !== 'string' ||
        !/^[a-f0-9-]{36}$/i.test(id) ||
        !Buffer.isBuffer(audio) ||
        !audio.length ||
        audio.length > MAX_AUDIO_BYTES ||
        mimeType !== socket.data.recordingMimeType ||
        !Number.isFinite(durationMs) ||
        durationMs < 80 ||
        durationMs > MAX_DURATION_MS
      ) {
        return respond(
          callback,
          failure('INVALID_CLIP', 'Send a valid voice clip, up to 60 seconds and 500 KB.'),
        );
      }
      const previous = socket.data.deliveries.get(id);
      if (previous === 'delivered') return respond(callback, { ok: true, id });
      if (previous === 'pending')
        return respond(callback, failure('PENDING', 'This clip is still sending.'));
      const quota = takeAttempt(socket.data.voiceAttempts, 10);
      if (!quota.ok)
        return respond(
          callback,
          failure(
            'VOICE_LIMIT',
            'You can send 10 clips per minute. Wait a little before retrying.',
            quota,
          ),
        );
      // Bound memory in a very long conversation. Recipients also deduplicate IDs.
      if (socket.data.deliveries.size >= 100)
        socket.data.deliveries.delete(socket.data.deliveries.keys().next().value);
      socket.data.deliveries.set(id, 'pending');
      try {
        const actualDuration = await inspectAudio(audio, mimeType);
        if (peerOf(socket, sessionId) !== peer)
          return respond(callback, failure('STALE_SESSION', 'That conversation has ended.'));
        peer.timeout(deliveryTimeout).emit(
          'voice:receive',
          {
            id,
            sessionId,
            mimeType,
            durationMs: actualDuration,
            audio,
          },
          (error, receipt) => {
            // An old acknowledgement must never touch a new session.
            if (socket.data.sessionId !== sessionId)
              return respond(callback, failure('STALE_SESSION', 'That conversation has ended.'));
            const delivered = !error && receipt?.ok === true;
            socket.data.deliveries.set(id, delivered ? 'delivered' : 'failed');
            respond(
              callback,
              delivered
                ? { ok: true, id, durationMs: actualDuration }
                : failure(
                    'DELIVERY_FAILED',
                    'Delivery was not confirmed. Tap retry; duplicate clips are ignored.',
                  ),
            );
          },
        );
      } catch (error) {
        if (socket.data.sessionId === sessionId) socket.data.deliveries.set(id, 'failed');
        respond(callback, failure('INVALID_AUDIO', error.message));
      }
    });

    socket.on('report', (payload, callback) => {
      const peer = peerOf(socket, payload?.sessionId);
      if (!peer || !REPORT_REASONS.includes(payload.reason)) {
        return respond(
          callback,
          failure('INVALID_REPORT', 'Choose a reason in an active conversation.'),
        );
      }
      // Only this fixed metadata is logged. Never log the audio or IP addresses.
      logger.warn(
        JSON.stringify({
          event: 'report',
          reason: payload.reason,
          reporterSocketId: socket.id,
          reportedSocketId: peer.id,
          at: new Date().toISOString(),
        }),
      );
      endChat(socket, 'reported');
      respond(callback, { ok: true });
    });
    socket.on('disconnect', () => {
      endChat(socket, 'disconnected');
      io.emit('online:count', io.sockets.sockets.size);
    });
  });

  return {
    app,
    io,
    httpServer,
    waiting,
    close: () =>
      new Promise((resolve) => {
        clearInterval(cleanup);
        io.close(() => resolve());
      }),
  };
}
