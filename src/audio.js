export const MAX_AUDIO_BYTES = 500 * 1024;
export const MAX_DURATION_MS = 60_000;
export const AUDIO_TYPES = [
  'audio/webm;codecs=opus',
  'audio/mp4',
  'audio/mp4;codecs=mp4a.40.2',
  'audio/webm',
];

export function getCapabilities() {
  const audio = document.createElement('audio');
  return {
    recordingTypes: AUDIO_TYPES.filter((type) => window.MediaRecorder?.isTypeSupported(type)),
    playbackTypes: AUDIO_TYPES.filter((type) => audio.canPlayType(type) !== ''),
  };
}

export function formatTime(milliseconds = 0) {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

// A short, valid voice note should read 0:01 rather than looking empty at 0:00.
export function formatDuration(milliseconds = 0) {
  if (!Number.isFinite(milliseconds) || milliseconds <= 0) return '0:00';
  return formatTime(Math.ceil(milliseconds / 1000) * 1000);
}

export function microphoneError(error) {
  if (['NotAllowedError', 'PermissionDeniedError', 'SecurityError'].includes(error.name)) {
    return 'Microphone access is blocked. Enable it in your browser settings, then try again.';
  }
  if (error.name === 'NotFoundError')
    return 'No microphone was found. Connect one, then try again.';
  if (error.name === 'NotReadableError')
    return 'Your microphone is busy. Close other apps using it, then try again.';
  return error.message || 'We could not open your microphone. Please try again.';
}
