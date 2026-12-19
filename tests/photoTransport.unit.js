import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createPhotoTransport } from '../src/photoTransport.js';

const pcs = new Map();
class Channel {
  label = 'photos';
  readyState = 'connecting';
  bufferedAmount = 0;
  send(data) {
    if (this.readyState !== 'open') throw Error('closed');
    const value = typeof data === 'string' ? data : data.slice(0);
    queueMicrotask(() => {
      if (this.other.readyState === 'open') this.other.onmessage?.({ data: value });
    });
  }
  close() { this.readyState = 'closed'; this.onclose?.(); }
}
class MockRTC {
  constructor() { this.id = randomUUID(); pcs.set(this.id, this); }
  createDataChannel() { this.channel = new Channel(); return this.channel; }
  async createOffer() { return { type: 'offer', sdp: this.id }; }
  async createAnswer() { return { type: 'answer', sdp: this.id }; }
  async setLocalDescription(description) { this.localDescription = { ...description, toJSON: () => description }; }
  async setRemoteDescription(description) {
    this.remoteDescription = description;
    const other = pcs.get(description.sdp);
    if (description.type === 'offer') {
      this.channel = new Channel();
      this.channel.other = other.channel;
      other.channel.other = this.channel;
      this.ondatachannel?.({ channel: this.channel });
    } else {
      for (const channel of [this.channel, other.channel]) { channel.readyState = 'open'; channel.onopen?.(); }
    }
  }
  async addIceCandidate() {}
  close() { this.channel?.close(); pcs.delete(this.id); }
}
const poll = async predicate => {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (predicate()) return;
    await new Promise(resolve => setTimeout(resolve, 10));
  }
  assert.fail('Timed out');
};
// A bounded multi-chunk JPEG-shaped fixture; transport does not render images.
const bytes = new Uint8Array(60_000);
bytes.set([255,216,255,192,0,11,8,0,32,0,32,1,1,17,0]);
bytes.set([255,217], bytes.length - 2);
const blob = new Blob([bytes], { type: 'image/jpeg' });

for (const size of [2, 3]) test(`photo chunks, individual Seen and cleanup for ${size} participants`, async () => {
  const original = globalThis.RTCPeerConnection;
  globalThis.RTCPeerConnection = MockRTC;
  const labels = Array.from({ length: size }, (_, i) => 'Stranger ' + (i + 1));
  const transports = new Map(), states = new Map(), received = [], seen = [];
  try {
    for (const self of labels) {
      const transport = createPhotoTransport({
        match: { self, peers: labels.filter(label => self !== label), sessionId: 'room' },
        key: 'consent',
        signal: data => queueMicrotask(() => transports.get(data.target)?.handleSignal({ ...data, sender: self })),
        onState: state => states.set(self, state),
        onPhoto: (id, receivedBlob, sender) => { received.push({ id, receivedBlob, sender, self }); return true; },
        onSeen: (id, count) => seen.push({ id, count, self }),
      });
      transports.set(self, transport);
    }
    await poll(() => labels.every(label => states.get(label) === 'ready'));
    const sender = transports.get(labels[0]);
    const id = randomUUID();
    assert.equal((await sender.send(id, blob)).ok, true);
    assert.equal(received.length, size - 1);
    for (const message of received) {
      assert.equal(message.id, id);
      assert.equal(message.sender, labels[0]);
      assert.deepEqual(new Uint8Array(await message.receivedBlob.arrayBuffer()), bytes);
    }
    assert.equal(seen.length, 0);
    for (const label of labels.slice(1)) assert.equal(transports.get(label).seen(id, labels[0]), true);
    await poll(() => seen.at(-1)?.count === size - 1);
    transports.get(labels[1]).seen(id, labels[0]);
    await new Promise(resolve => setTimeout(resolve, 20));
    assert.equal(seen.length, size - 1);
    sender.close();
    assert.equal((await sender.send(randomUUID(), blob)).ok, false);
  } finally {
    for (const transport of transports.values()) transport.close();
    globalThis.RTCPeerConnection = original;
  }
});
