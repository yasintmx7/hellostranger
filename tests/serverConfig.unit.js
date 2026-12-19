import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveServerConfig } from '../src/serverConfig.js';

test('production without a relay URL is explicitly unavailable, never localhost', () => {
  const config = resolveServerConfig('', false);
  assert.equal(config.available, false);
  assert.equal(config.url, null);
  assert.equal(config.reason, 'missing');
});

test('production accepts a public HTTPS relay origin', () => {
  assert.deepEqual(resolveServerConfig(' https://example-relay.onrender.com/ ', false), {
    available: true,
    url: 'https://example-relay.onrender.com',
  });
});

test('production rejects local, insecure, malformed, and credential-bearing endpoints', () => {
  for (const input of [
    'http://localhost:3001',
    'https://localhost',
    'https://127.0.0.1',
    'https://[::1]',
    'http://example.onrender.com',
    'not-a-url',
    'https://name:password@example.com',
    'https://example.com/path',
    'https://example.com?token=abc',
  ]) {
    assert.equal(resolveServerConfig(input, false).available, false, input);
  }
});

test('development defaults to the same-origin Vite proxy and allows explicit local overrides', () => {
  assert.deepEqual(resolveServerConfig(undefined, true), { available: true, url: undefined });
  assert.deepEqual(resolveServerConfig('http://localhost:3101', true), {
    available: true,
    url: 'http://localhost:3101',
  });
});
