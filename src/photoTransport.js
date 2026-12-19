import { MAX_PHOTO_BYTES, CHUNK_BYTES, TRANSFER_TIMEOUT, MAX_PHOTO_MESSAGES, validPhotoId, validPhotoBytes, takePhotoAttempt } from './photoProtocol.js';

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

// Built only after every participant explicitly enables direct sharing.
export function createPhotoTransport({ match, key, signal, onState, onPhoto, onSeen }) {
  const peers = new Map();
  const attempts = [];
  const sent = new Map();
  let closed = false;
  let sending = false;
  let timeout;
  const ready = () => !closed && peers.size === match.peers.length &&
    [...peers.values()].every(peer => peer.channel?.readyState === 'open');
  function state() {
    if (closed) return;
    if (ready()) { clearTimeout(timeout); onState('ready'); }
    else if ([...peers.values()].some(peer => peer.failed)) { clearTimeout(timeout); onState('failed'); }
    else onState('connecting');
  }
  function clearIncoming(peer) {
    clearTimeout(peer.incoming?.timer);
    peer.incoming = null;
  }
  function fail(peer) {
    if (closed) return;
    peer.failed = true;
    clearIncoming(peer);
    for (const result of peer.pending.values()) result(false);
    peer.pending.clear();
    try { peer.channel?.close(); peer.pc.close(); } catch {}
    state();
  }
  function control(peer, data) {
    if (!closed && peer.channel?.readyState === 'open') {
      try { peer.channel.send(JSON.stringify(data)); return true; } catch {}
    }
    return false;
  }
  function receive(peer, data) {
    if (closed) return;
    if (data instanceof ArrayBuffer) {
      const incoming = peer.incoming;
      if (!incoming || !data.byteLength || data.byteLength > CHUNK_BYTES || incoming.offset + data.byteLength > incoming.bytes.length) {
        clearIncoming(peer); return;
      }
      incoming.bytes.set(new Uint8Array(data), incoming.offset);
      incoming.offset += data.byteLength;
      return;
    }
    if (typeof data !== 'string' || data.length > 512) return;
    let msg;
    try { msg = JSON.parse(data); } catch { return; }
    if (!msg || !validPhotoId(msg.id)) return;
    if (msg.type === 'start') {
      if (peer.incoming) { clearIncoming(peer); return; }
      if (!Number.isInteger(msg.size) || msg.size < 12 || msg.size > MAX_PHOTO_BYTES || !takePhotoAttempt(peer.attempts)) return;
      const incoming = { id: msg.id, bytes: new Uint8Array(msg.size), offset: 0 };
      incoming.timer = setTimeout(() => { if (peer.incoming === incoming) clearIncoming(peer); }, TRANSFER_TIMEOUT);
      peer.incoming = incoming;
    } else if (msg.type === 'end') {
      const incoming = peer.incoming;
      if (!incoming || incoming.id !== msg.id) return;
      clearIncoming(peer);
      if (incoming.offset !== incoming.bytes.length || !validPhotoBytes(incoming.bytes)) return;
      if (!peer.received.has(msg.id)) {
        const accepted = onPhoto(msg.id, new Blob([incoming.bytes], { type: 'image/jpeg' }), peer.label);
        if (!accepted) return;
        peer.received.add(msg.id);
        if (peer.received.size > MAX_PHOTO_MESSAGES * 2) peer.received.delete(peer.received.values().next().value);
      }
      control(peer, { type: 'ack', id: msg.id });
    } else if (msg.type === 'ack') {
      peer.pending.get(msg.id)?.(true);
    } else if (msg.type === 'seen') {
      const entry = sent.get(msg.id);
      if (!entry || entry.seen.has(peer.label)) return;
      entry.seen.add(peer.label);
      onSeen(msg.id, entry.seen.size);
    }
  }
  function attach(peer, channel) {
    if (closed || peer.channel || channel.label !== 'photos') { channel.close(); return; }
    peer.channel = channel;
    channel.binaryType = 'arraybuffer';
    channel.onopen = state;
    channel.onmessage = event => receive(peer, event.data);
    channel.onclose = () => { if (!closed && !peer.failed) fail(peer); };
    channel.onerror = () => { if (!closed && !peer.failed) fail(peer); };
    state();
  }
  function emit(peer, payload) {
    if (!closed) signal({ sessionId: match.sessionId, key, target: peer.label, ...payload });
  }
  async function applySignal({ sender, description, candidate }) {
    const peer = peers.get(sender);
    if (closed || !peer || peer.failed) return;
    try {
      if (description) {
        await peer.pc.setRemoteDescription(description);
        if (closed || peer.failed) return;
        for (const ice of peer.ice.splice(0)) await peer.pc.addIceCandidate(ice);
        if (description.type === 'offer') {
          await peer.pc.setLocalDescription(await peer.pc.createAnswer());
          emit(peer, { description: peer.pc.localDescription.toJSON() });
        }
      } else if (candidate) {
        if (peer.pc.remoteDescription) await peer.pc.addIceCandidate(candidate);
        else if (peer.ice.length < 64) peer.ice.push(candidate);
      }
    } catch { if (!peer.failed) fail(peer); }
  }
  // Serialize signaling for each peer; ICE can arrive while setRemoteDescription awaits.
  function handleSignal(payload) {
    if (payload.key !== key) return;
    const peer = peers.get(payload.sender);
    if (peer) peer.signals = peer.signals.then(() => applySignal(payload)).catch(() => fail(peer));
  }

  function close() {
    if (closed) return;
    closed = true;
    clearTimeout(timeout);
    for (const peer of peers.values()) {
      clearIncoming(peer);
      for (const resolve of peer.pending.values()) resolve(false);
      peer.pending.clear();
      try { peer.channel?.close(); peer.pc.close(); } catch {}
    }
    peers.clear(); sent.clear();
  }
  try {
    for (const label of match.peers) {
      const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
      const peer = { label, pc, channel: null, incoming: null, attempts: [], received: new Set(), pending: new Map(), ice: [], signals: Promise.resolve(), failed: false };
      peers.set(label, peer);
      pc.onicecandidate = ({ candidate }) => { if (candidate) emit(peer, { candidate: candidate.toJSON() }); };
      pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' || pc.connectionState === 'closed') { if (!peer.failed) fail(peer); } };
      pc.ondatachannel = ({ channel }) => attach(peer, channel);
      if (match.self < label) attach(peer, pc.createDataChannel('photos', { ordered: true }));
    }
    timeout = setTimeout(() => { if (!ready()) for (const peer of peers.values()) if (peer.channel?.readyState !== 'open') fail(peer); }, TRANSFER_TIMEOUT);
    for (const peer of peers.values()) if (match.self < peer.label) {
      (async () => {
        await peer.pc.setLocalDescription(await peer.pc.createOffer());
        emit(peer, { description: peer.pc.localDescription.toJSON() });
      })().catch(() => fail(peer));
    }
  } catch { close(); onState('failed'); }

  async function sendTo(peer, id, bytes) {
    if (!ready() || peer.failed) return false;
    const deadline = Date.now() + TRANSFER_TIMEOUT;
    let timer;
    const receipt = new Promise(resolve => {
      peer.pending.set(id, resolve);
      timer = setTimeout(() => resolve(false), TRANSFER_TIMEOUT);
    });
    try {
      if (!control(peer, { type: 'start', id, size: bytes.byteLength })) return false;
      for (let offset = 0; offset < bytes.byteLength; offset += CHUNK_BYTES) {
        while (peer.channel.bufferedAmount > 128 * 1024) {
          if (!ready() || Date.now() >= deadline) throw new Error('Transfer interrupted');
          await wait(25);
        }
        if (!ready() || Date.now() >= deadline) throw new Error('Transfer interrupted');
        peer.channel.send(bytes.slice(offset, offset + CHUNK_BYTES));
      }
      if (!control(peer, { type: 'end', id })) return false;
      return await receipt;
    } catch { return false; }
    finally { clearTimeout(timer); peer.pending.delete(id); }
  }

  async function send(id, blob) {
    if (!ready()) return { ok: false, message: 'Photo connection is not ready.' };
    if (sending) return { ok: false, message: 'Wait for your current photo to finish.' };
    if (!takePhotoAttempt(attempts)) return { ok: false, message: 'You can send 10 photos per minute.' };
    sending = true;
    try {
      const bytes = await blob.arrayBuffer();
      if (!validPhotoBytes(new Uint8Array(bytes))) return { ok: false, message: 'Invalid photo.' };
      if (!sent.has(id)) sent.set(id, { seen: new Set() });
      if (sent.size > MAX_PHOTO_MESSAGES * 2) sent.delete(sent.keys().next().value);
      const results = await Promise.all([...peers.values()].map(peer => sendTo(peer, id, bytes)));
      const count = results.filter(Boolean).length;
      return { ok: count === match.peers.length, message: count ? 'Only some people received this photo.' : 'Photo delivery was not confirmed.' };
    } catch { return { ok: false, message: 'Photo transfer failed.' }; }
    finally { sending = false; }
  }
  return {
    handleSignal, close, send,
    seen: (id, label) => { const peer = peers.get(label); return !!peer && control(peer, { type: 'seen', id }); },
  };
}
