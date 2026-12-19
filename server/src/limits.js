export const MAX_AUDIO_BYTES = 500 * 1024;
export const MAX_DURATION_MS = 60_000;
export const AUDIO_TYPES = [
  'audio/webm;codecs=opus',
  'audio/mp4',
  'audio/mp4;codecs=mp4a.40.2',
  'audio/webm',
];
export const REPORT_REASONS = ['harassment', 'sexual-content', 'hate', 'personal-info', 'other'];

// A sliding window, rather than a counter that resets at a minute boundary.
export function takeAttempt(timestamps, limit, now = Date.now()) {
  while (timestamps.length && timestamps[0] <= now - 60_000) timestamps.shift();
  if (timestamps.length >= limit) {
    return { ok: false, retryAfterMs: Math.max(1, timestamps[0] + 60_000 - now) };
  }
  timestamps.push(now);
  return { ok: true };
}
