import { useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { getCapabilities, MAX_AUDIO_BYTES, microphoneError } from '../audio.js';
import { createPhotoTransport } from '../photoTransport.js';
import { MAX_PHOTO_MESSAGES, PHOTO_TTL } from '../photoProtocol.js';
import { resolveServerConfig } from '../serverConfig.js';

const serverConfig = resolveServerConfig(import.meta.env.VITE_SERVER_URL, import.meta.env.DEV);

export function useChat() {
  const socketRef = useRef(null);
  const sessionRef = useRef(null);
  const messagesRef = useRef([]);
  const receivedIds = useRef(new Set());
  const photoRef = useRef(null);
  const photoKey = useRef(null);
  const photoSendingRef = useRef(false);
  const [photoSending, setPhotoSending] = useState(false);
  const [photoStatus, setPhotoStatus] = useState({ enabled: false, count: 0, state: 'off' });
  const recordingPeers = useRef(new Set());
  const resetAudio = useRef(() => {});
  const operation = useRef(0);
  const [groupSize, setGroupSize] = useState(2);
  const [connected, setConnected] = useState(false);
  const [connectionState, setConnectionState] = useState(
    serverConfig.available ? 'connecting' : 'unavailable',
  );
  const [online, setOnline] = useState(null);
  const [status, setStatus] = useState('landing');
  const [session, setSession] = useState(null);
  const [messages, setMessages] = useState([]);
  const [peerRecording, setPeerRecording] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [retryAt, setRetryAt] = useState(0);

  const updateMessages = useCallback((update) => {
    messagesRef.current = update(messagesRef.current);
    setMessages(messagesRef.current);
  }, []);
  const clearPhotos = useCallback(() => {
    photoRef.current?.close();
    photoRef.current = null;
    photoKey.current = null;
    photoSendingRef.current = false;
    setPhotoSending(false);
    updateMessages(items => items.filter(item => {
      if (item.kind !== 'photo') return true;
      if (item.url) URL.revokeObjectURL(item.url);
      return false;
    }));
  }, [updateMessages]);
  const appendPhoto = useCallback((photo) => {
    if (messagesRef.current.some(item => item.id === photo.id)) return false;
    const message = { ...photo, kind: 'photo', expires: Date.now() + PHOTO_TTL, url: URL.createObjectURL(photo.blob) };
    updateMessages(items => {
      const photos = items.filter(item => item.kind === 'photo');
      const evicted = new Set(photos.slice(0, Math.max(0, photos.length - MAX_PHOTO_MESSAGES + 1)).map(item => item.id));
      return [...items.filter(item => {
        if (item.kind !== 'photo' || !evicted.has(item.id)) return true;
        URL.revokeObjectURL(item.url);
        return false;
      }), message];
    });
    return true;
  }, [updateMessages]);
  useEffect(() => {
    const expire = () => {
      const now = Date.now();
      if (messagesRef.current.some(item => item.kind === 'photo' && item.expires <= now)) {
        updateMessages(items => items.filter(item => {
          if (item.kind !== 'photo' || item.expires > now) return true;
          URL.revokeObjectURL(item.url);
          return false;
        }));
      }
    };
    const timer = setInterval(expire, 5000);
    document.addEventListener('visibilitychange', expire);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', expire); };
  }, [updateMessages]);
  const clearMessages = useCallback(() => {
    messagesRef.current.forEach((message) => { if (message.url) URL.revokeObjectURL(message.url); });
    messagesRef.current = [];
    receivedIds.current.clear();
    setMessages([]);
  }, []);
  const clearSession = useCallback(() => {
    resetAudio.current();
    clearPhotos();
    setPhotoStatus({ enabled: false, count: 0, state: 'off' });
    sessionRef.current = null;
    setSession(null);
    recordingPeers.current.clear();
    setPeerRecording(false);
    clearMessages();
  }, [clearMessages, clearPhotos]);

  const request = useCallback(
    (event, payload, timeout = 20_000) =>
      new Promise((resolve) => {
        const socket = socketRef.current;
        if (!socket?.connected)
          return resolve({
            ok: false,
            message: 'The server is reconnecting. Please try again in a moment.',
          });
        socket.timeout(timeout).emit(event, payload, (error, result) => {
          resolve(
            error
              ? { ok: false, message: 'The request timed out. Please try again.' }
              : (result ?? { ok: false, message: 'Please try again.' }),
          );
        });
      }),
    [],
  );

  useEffect(() => {
    if (!serverConfig.available) {
      // This belongs in developer diagnostics, not the visitor-facing page.
      console.warn(
        'Hello Stranger: set VITE_SERVER_URL to the public HTTPS relay origin and redeploy the frontend.',
      );
      return;
    }
    // In development, the Vite proxy keeps traffic on the page's own origin.
    const socket = io(serverConfig.url, {
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      timeout: 20_000,
    });
    socketRef.current = socket;
    socket.on('connect', () => {
      setConnected(true);
      setConnectionState('connected');
      setError('');
    });
    socket.on('connect_error', () => {
      setConnected(false);
      setOnline(null);
      setConnectionState('offline');
    });
    socket.on('disconnect', () => {
      operation.current++;
      setConnected(false);
      setConnectionState('reconnecting');
      setOnline(null);
      setBusy(false);
      clearSession();
      setStatus((current) => (['landing', 'mic-denied'].includes(current) ? current : 'left'));
      setNotice('Connection lost. Your conversation was cleared.');
    });
    socket.on('online:count', setOnline);
    socket.on('match:waiting', () => setStatus('waiting'));
    socket.on('match:found', (match) => {
      clearPhotos();
      setPhotoStatus({ enabled: false, count: 0, state: 'off' });
      clearMessages();
      sessionRef.current = match;
      setSession(match);
      recordingPeers.current.clear();
    setPeerRecording(false);
      setError('');
      setNotice('');
      setStatus('matched');
    });
    socket.on('photo:status', ({ sessionId, enabled, enabledCount, key }) => {
      const match = sessionRef.current;
      if (match?.sessionId !== sessionId) return;
      if (!key) {
        if (photoKey.current) clearPhotos();
        setPhotoStatus({ enabled, count: enabledCount, state: enabled ? 'waiting' : 'off' });
        return;
      }
      if (!enabled || !match.self || !Array.isArray(match.peers)) return;
      if (photoKey.current === key) {
        setPhotoStatus(previous => ({ ...previous, enabled, count: enabledCount }));
        return;
      }
      clearPhotos();
      photoKey.current = key;
      setPhotoStatus({ enabled, count: enabledCount, state: 'connecting' });
      photoRef.current = createPhotoTransport({
        match, key,
        signal: payload => socket.emit('photo:signal', payload),
        onState: state => {
          if (photoKey.current === key) setPhotoStatus(previous => ({ ...previous, state }));
        },
        onPhoto: (id, blob, sender) => photoKey.current === key && appendPhoto({ id, blob, sender, mine: false, state: 'sent' }),
        onSeen: (id, count) => {
          if (photoKey.current !== key) return;
          updateMessages(items => items.map(item => item.kind === 'photo' && item.mine && item.id === id ? { ...item, seen: count } : item));
        },
      });
    });
    socket.on('photo:signal', payload => {
      if (sessionRef.current?.sessionId === payload.sessionId && photoKey.current === payload.key) photoRef.current?.handleSignal(payload);
    });
    socket.on('session:ended', ({ sessionId, reason }) => {
      if (sessionRef.current?.sessionId !== sessionId) return;
      operation.current++;
      clearSession();
      setBusy(false);
      setStatus('left');
      setNotice(
        reason === 'reported' ? 'This conversation was ended after a report.' : 'Stranger left',
      );
    });
    socket.on('recording', ({ sessionId, active, sender = 'Stranger' }) => {
      if (sessionRef.current?.sessionId !== sessionId) return;
      if (active) recordingPeers.current.add(sender); else recordingPeers.current.delete(sender);
      setPeerRecording(recordingPeers.current.size > 0);
    });
    socket.on('message:seen', ({ sessionId, id, count }) => {
      if (sessionRef.current?.sessionId !== sessionId) return;
      updateMessages(items => items.map(item => item.mine && item.id === id ? { ...item, seen: count } : item));
    });
    socket.on('text:receive', (message) => {
      if (sessionRef.current?.sessionId !== message.sessionId || receivedIds.current.has(message.id)) return;
      receivedIds.current.add(message.id);
      updateMessages(items => [...items, { ...message, mine: false, kind: 'text', state: 'sent' }]);
    });
    socket.on('voice:receive', (clip, receipt) => {
      if (
        sessionRef.current?.sessionId !== clip.sessionId ||
        !clip.audio ||
        clip.audio.byteLength > MAX_AUDIO_BYTES
      ) {
        return receipt?.({ ok: false });
      }
      if (receivedIds.current.has(clip.id)) return receipt?.({ ok: true });
      receivedIds.current.add(clip.id);
      const blob = new Blob([clip.audio], { type: clip.mimeType });
      updateMessages((messages) => [
        ...messages,
        {
          id: clip.id,
          sender: clip.sender,
          blob,
          url: URL.createObjectURL(blob),
          durationMs: clip.durationMs,
          mine: false,
          state: 'sent',
          unplayed: true,
        },
      ]);
      receipt?.({ ok: true });
    });
    const pageHide = () => { socket.disconnect(); clearSession(); };
    const pageShow = event => { if (event.persisted) socket.connect(); };
    window.addEventListener('pagehide', pageHide);
    window.addEventListener('pageshow', pageShow);
    return () => {
      window.removeEventListener('pagehide', pageHide);
      window.removeEventListener('pageshow', pageShow);
      socket.removeAllListeners();
      socket.disconnect();
      clearSession();
    };
  }, [clearMessages, clearPhotos, clearSession, updateMessages, appendPhoto]);

  const retryConnection = useCallback(() => {
    if (!serverConfig.available || socketRef.current?.connected) return;
    setConnectionState('connecting');
    socketRef.current?.disconnect();
    socketRef.current?.connect();
  }, []);

  const showFailure = useCallback((result) => {
    setError(result.message || 'Something went wrong. Please try again.');
    if (result.retryAfterMs) setRetryAt(Date.now() + result.retryAfterMs);
  }, []);

  const find = useCallback(
    async (prepare, next = false) => {
      if (busy) return;
      if (!socketRef.current?.connected) {
        setConnectionState(serverConfig.available ? 'offline' : 'unavailable');
        return;
      }
      const thisOperation = ++operation.current;
      setBusy(true);
      setError('');
      setNotice('');
      const oldSession = sessionRef.current;
      if (!next) setStatus('permission');
      try {
        const capabilities = getCapabilities();
        if (!capabilities.recordingTypes.length)
          throw new Error(
            'Your browser does not support voice recording. Try a recent Safari or Chrome browser.',
          );
        await prepare();
        if (thisOperation !== operation.current) return;
        if (next) clearSession();
        const result = await request(next ? 'match:next' : 'match:join', {
          adultConfirmed: true,
          groupSize,
          capabilities,
          sessionId: oldSession?.sessionId,
        });
        if (thisOperation !== operation.current) return;
        if (!result.ok) {
          clearSession();
          setStatus('left');
          showFailure(result);
        }
        // The server emits waiting/found before the acknowledgement. Don't overwrite it.
      } catch (error) {
        if (thisOperation !== operation.current) return;
        clearSession();
        setStatus('mic-denied');
        setError(microphoneError(error));
      } finally {
        if (thisOperation === operation.current) setBusy(false);
      }
    },
    [busy, clearSession, request, showFailure, groupSize],
  );

  const end = useCallback(async () => {
    const thisOperation = ++operation.current;
    const sessionId = sessionRef.current?.sessionId;
    clearSession();
    setStatus('landing');
    setNotice('');
    setError('');
    setBusy(false);
    // Disconnect on an unacknowledged end so the server cannot leave a ghost queue entry.
    const result = await request('match:end', { sessionId }, 5000);
    if (!result.ok && thisOperation === operation.current) {
      socketRef.current?.disconnect();
      socketRef.current?.connect();
    }
  }, [clearSession, request]);

  const send = useCallback(
    async (clip, existingId) => {
      const match = sessionRef.current;
      if (!match) return;
      const id = existingId || crypto.randomUUID();
      if (existingId)
        updateMessages((messages) =>
          messages.map((item) =>
            item.id === id ? { ...item, state: 'sending', error: '' } : item,
          ),
        );
      else
        updateMessages((messages) => [
          ...messages,
          {
            ...clip,
            id,
            url: URL.createObjectURL(clip.blob),
            mine: true,
            state: 'sending',
          },
        ]);
      const audio = await clip.blob.arrayBuffer();
      if (sessionRef.current?.sessionId !== match.sessionId) return;
      const result = await request('voice:send', {
        id,
        sessionId: match.sessionId,
        audio,
        mimeType: clip.mimeType,
        durationMs: clip.durationMs,
      });
      if (sessionRef.current?.sessionId !== match.sessionId) return;
      updateMessages((messages) =>
        messages.map((item) =>
          item.id === id
            ? {
                ...item,
                state: result.ok ? 'sent' : 'failed',
                error: result.message,
                durationMs: result.durationMs ?? item.durationMs,
              }
            : item,
        ),
      );
    },
    [request, updateMessages],
  );

  const recording = useCallback((active) => {
    if (sessionRef.current && socketRef.current?.connected) {
      socketRef.current.volatile.emit('recording', {
        sessionId: sessionRef.current.sessionId,
        active,
      });
    }
  }, []);

  const report = useCallback(
    async (reason) => {
      const sessionId = sessionRef.current?.sessionId;
      if (!sessionId || busy) return false;
      setBusy(true);
      const result = await request('report', { sessionId, reason }, 5000);
      setBusy(false);
      if (!result.ok) {
        showFailure(result);
        return false;
      }
      operation.current++;
      clearSession();
      setStatus('left');
      setNotice('Report submitted. The conversation has ended.');
      return true;
    },
    [busy, clearSession, request, showFailure],
  );

  const played = useCallback((id) => {
    const item = messagesRef.current.find(message => message.id === id);
    if (!item || item.mine || item.read || !sessionRef.current) return;
    if (item.kind === 'photo') {
      if (!photoRef.current?.seen(id, item.sender)) return;
      updateMessages(items => items.map(message => message.id === id ? { ...message, read: true } : message));
      return;
    }
    updateMessages(items => items.map(message => message.id === id ? { ...message, unplayed: false, read: true } : message));
    socketRef.current?.emit('message:seen', { id, sessionId: sessionRef.current.sessionId });
  }, [updateMessages]);
  const sendText = useCallback(async (text, existingId) => {
    const match = sessionRef.current;
    text = text.trim();
    if (!match || !text || text.length > 2000) return;
    const id = existingId || crypto.randomUUID();
    updateMessages(items => existingId ? items.map(item => item.id === id ? { ...item, state: 'sending' } : item) : [...items, { id, text, kind: 'text', mine: true, state: 'sending' }]);
    const result = await request('text:send', { id, text, sessionId: match.sessionId }, 8000);
    if (sessionRef.current?.sessionId !== match.sessionId) return;
    updateMessages(items => items.map(item => item.id === id ? { ...item, state: result.ok ? 'sent' : 'failed', error: result.message } : item));
    if (!result.ok) setError(result.message || 'Text delivery failed. Please retry.');
  }, [request, updateMessages]);
  const enablePhotos = useCallback(async enabled => {
    const match = sessionRef.current;
    if (!match || !match.self || !Array.isArray(match.peers)) return false;
    if (enabled && typeof RTCPeerConnection !== 'function') {
      setError('This browser does not support direct photo sharing.'); return false;
    }
    const result = await request('photo:enable', { sessionId: match.sessionId, enabled }, 5000);
    if (sessionRef.current !== match) return false;
    if (!result.ok) setError(result.message || 'Could not change photo sharing.');
    return result.ok;
  }, [request]);
  const sendPhoto = useCallback(async blob => {
    const transport = photoRef.current;
    const key = photoKey.current;
    if (!transport || !key || photoSendingRef.current) return false;
    const id = crypto.randomUUID();
    photoSendingRef.current = true;
    setPhotoSending(true);
    appendPhoto({ id, blob, mine: true, state: 'sending' });
    const result = await transport.send(id, blob);
    if (photoKey.current !== key) return false;
    photoSendingRef.current = false;
    setPhotoSending(false);
    updateMessages(items => items.map(item => {
      if (item.id !== id || item.kind !== 'photo') return item;
      if (result.ok) return { ...item, state: 'sent' };
      URL.revokeObjectURL(item.url);
      return { ...item, blob: null, url: null, state: 'failed', error: result.message };
    }));
    return result.ok;
  }, [appendPhoto, updateMessages]);
  return {
    photoStatus, photoSending, enablePhotos, sendPhoto,
    groupSize, setGroupSize, sendText,
    connected,
    connectionState,
    retryConnection,
    online,
    status,
    session,
    messages,
    peerRecording,
    error,
    notice,
    busy,
    retryAt,
    find,
    end,
    send,
    recording,
    report,
    played,
    setError,
    resetAudio,
  };
}

