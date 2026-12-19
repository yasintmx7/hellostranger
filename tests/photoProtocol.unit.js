import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_PHOTO_BYTES, takePhotoAttempt, validPhotoBytes, validPhotoId } from '../src/photoProtocol.js';

const jpeg = (width, height) => Uint8Array.from([
  255, 216, 255, 192, 0, 11, 8, height >> 8, height & 255,
  width >> 8, width & 255, 1, 1, 17, 0, 255, 217,
]);
test('rejects oversized, malformed and oversized-dimension images', () => {
  assert.equal(validPhotoBytes(jpeg(1280, 720)), true);
  assert.equal(validPhotoBytes(jpeg(1281, 720)), false);
  assert.equal(validPhotoBytes(jpeg(0, 720)), false);
  assert.equal(validPhotoBytes(jpeg(1280, 720).slice(0, -1)), false);
  assert.equal(validPhotoBytes(new Uint8Array(MAX_PHOTO_BYTES + 1)), false);
  assert.equal(validPhotoBytes(Uint8Array.from([60, 115, 118, 103])), false);
});
test('photo rate is rolling and bounded, not a lifetime limit', () => {
  const attempts = [];
  for (let i = 0; i < 10; i++) assert.equal(takePhotoAttempt(attempts, 1000 + i), true);
  assert.equal(takePhotoAttempt(attempts, 2000), false);
  assert.equal(takePhotoAttempt(attempts, 61000), true);
  assert.equal(attempts.length, 10);
});
test('only UUID-shaped transfer IDs are accepted', () => {
  assert.equal(validPhotoId('12345678-1234-1234-1234-123456789012'), true);
  assert.equal(validPhotoId('invalid'), false);
});
