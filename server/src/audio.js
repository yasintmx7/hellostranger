import { spawn } from 'node:child_process';
import ffprobe from '@ffprobe-installer/ffprobe';
import { MAX_DURATION_MS } from './limits.js';

let running = 0;

// Inspect the actual container/packet timestamps, not just a duration supplied
// by the sender. Audio goes through stdin and is NEVER written to a temp file.
// The installer package supplies the correct binary on Windows/Linux/macOS.
export async function inspectAudio(audio, mimeType) {
  if (running >= 2) throw new Error('Audio service is busy. Please retry in a moment.');
  running++;
  try {
    const details = await new Promise((resolve, reject) => {
      const child = spawn(
        ffprobe.path,
        [
          '-v',
          'error',
          '-protocol_whitelist',
          'pipe',
          '-i',
          'pipe:0',
          '-show_packets',
          '-show_streams',
          '-show_format',
          '-show_entries',
          'packet=pts_time,dts_time,duration_time:stream=codec_type,codec_name:format=format_name',
          '-of',
          'json',
        ],
        { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] },
      );
      let output = '';
      const timeout = setTimeout(() => {
        child.kill();
        reject(new Error('Audio validation timed out. Please retry.'));
      }, 5000);
      child.stdout.on('data', (chunk) => {
        output += chunk.toString();
        if (output.length > 1_000_000) child.kill();
      });
      child.on('error', reject);
      child.stdin.on('error', () => {}); // A malformed clip can make ffprobe exit early.
      child.on('close', (code) => {
        clearTimeout(timeout);
        try {
          if (code !== 0) throw new Error();
          resolve(JSON.parse(output));
        } catch {
          reject(new Error('This voice clip could not be read. Please record it again.'));
        }
      });
      child.stdin.end(audio);
    });

    const streams = details.streams ?? [];
    if (
      streams.length !== 1 ||
      streams[0].codec_type !== 'audio' ||
      !['opus', 'aac'].includes(streams[0].codec_name)
    ) {
      throw new Error('Only Opus or AAC voice audio is supported.');
    }
    const format = details.format?.format_name ?? '';
    if (mimeType.startsWith('audio/webm') ? !format.includes('webm') : !format.includes('mp4')) {
      throw new Error('The audio format does not match the recording.');
    }
    let first = Infinity;
    let last = -Infinity;
    for (const packet of details.packets ?? []) {
      const start = Number(packet.pts_time ?? packet.dts_time);
      const duration = Number(packet.duration_time);
      if (!Number.isFinite(start)) continue;
      first = Math.min(first, start);
      last = Math.max(last, start + (Number.isFinite(duration) ? duration : 0));
    }
    const durationMs = Math.round((last - first) * 1000);
    // Encoders may add a tiny packet of padding at the 60-second boundary.
    if (!Number.isFinite(durationMs) || durationMs < 80 || durationMs > MAX_DURATION_MS + 250) {
      throw new Error('Voice messages must be between a moment and 60 seconds long.');
    }
    return Math.min(durationMs, MAX_DURATION_MS);
  } finally {
    running--;
  }
}
