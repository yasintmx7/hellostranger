import { useCallback, useEffect, useRef, useState } from 'react';
import { MAX_AUDIO_BYTES, MAX_DURATION_MS, microphoneError } from '../audio.js';

// All audio is kept in local Blob objects. A completed clip is handed to useChat.
export function useRecorder({ onClip, onRecording, onError }) {
  const callbacks = useRef({ onClip, onRecording, onError });
  callbacks.current = { onClip, onRecording, onError };
  const stream = useRef(null);
  const recorder = useRef(null);
  const pendingPermission = useRef(null);
  const generation = useRef(0);
  const phaseRef = useRef('idle');
  const action = useRef('cancel');
  const startedAt = useRef(0);
  const duration = useRef(0);
  const timers = useRef([]);
  const [phase, setPhase] = useState('idle');
  const [elapsed, setElapsed] = useState(0);

  const clearTimers = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  }, []);

  const prepare = useCallback(async () => {
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      throw new Error(
        'Microphone access needs HTTPS (or localhost). Open the secure version of this site.',
      );
    }
    if (!window.MediaRecorder)
      throw new Error('Voice recording is not supported. Try a recent Safari or Chrome browser.');
    if (stream.current?.getAudioTracks().some((track) => track.readyState === 'live'))
      return stream.current;
    if (pendingPermission.current) return pendingPermission.current;
    const requestedGeneration = generation.current;
    const request = navigator.mediaDevices
      .getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          channelCount: 1,
        },
        video: false,
      })
      .then((media) => {
        if (requestedGeneration !== generation.current) {
          media.getTracks().forEach((track) => track.stop());
          throw new DOMException('Microphone request cancelled.', 'AbortError');
        }
        // Permission is ready, but sound is only captured into a clip when recording.
        media.getAudioTracks().forEach((track) => {
          track.enabled = false;
        });
        stream.current = media;
        return media;
      })
      .finally(() => {
        if (pendingPermission.current === request) pendingPermission.current = null;
      });
    pendingPermission.current = request;
    return request;
  }, []);

  const stop = useCallback(
    (nextAction = 'send') => {
      action.current = nextAction;
      if (phaseRef.current === 'starting') return;
      if (recorder.current?.state === 'recording') {
        duration.current = Math.min(MAX_DURATION_MS, performance.now() - startedAt.current);
        clearTimers();
        recorder.current.stop();
        stream.current?.getAudioTracks().forEach((track) => {
          track.enabled = false;
        });
        callbacks.current.onRecording(false);
        phaseRef.current = 'finishing';
        setPhase('finishing');
      }
    },
    [clearTimers],
  );

  const start = useCallback(
    async (mimeType) => {
      if (phaseRef.current !== 'idle') return;
      const currentGeneration = generation.current;
      phaseRef.current = 'starting';
      setPhase('starting');
      action.current = null;
      try {
        const media = await prepare();
        if (currentGeneration !== generation.current) return;
        // The user may have released/cancelled while permission was resolving.
        if (action.current !== null) {
          phaseRef.current = 'idle';
          setPhase('idle');
          return;
        }
        const instance = new MediaRecorder(media, { mimeType, audioBitsPerSecond: 48_000 });
        const chunks = [];
        let bytes = 0;
        recorder.current = instance;
        instance.ondataavailable = ({ data }) => {
          if (data.size) {
            chunks.push(data);
            bytes += data.size;
          }
          // Leave room for the final encoder chunk (some Safari versions ignore bitrate).
          if (bytes >= 440 * 1024 && instance.state === 'recording') stop('send');
        };
        instance.onerror = () => {
          stop('cancel');
          callbacks.current.onError('Recording was interrupted. Please try again.');
        };
        instance.onstop = () => {
          if (currentGeneration !== generation.current) return;
          clearTimers();
          media.getAudioTracks().forEach((track) => {
            track.enabled = false;
          });
          callbacks.current.onRecording(false);
          phaseRef.current = 'idle';
          setPhase('idle');
          const blob = new Blob(chunks, { type: mimeType });
          if (action.current !== 'send') return;
          if (blob.size > MAX_AUDIO_BYTES)
            return callbacks.current.onError(
              'This clip is too large. Please try a shorter recording.',
            );
          if (duration.current < 120 || !blob.size) return;
          callbacks.current.onClip({ blob, mimeType, durationMs: Math.round(duration.current) });
        };
        media.getAudioTracks().forEach((track) => {
          track.enabled = true;
        });
        startedAt.current = performance.now();
        setElapsed(0);
        instance.start(250);
        phaseRef.current = 'recording';
        setPhase('recording');
        callbacks.current.onRecording(true);
        timers.current = [
          setInterval(
            () => setElapsed(Math.min(MAX_DURATION_MS, performance.now() - startedAt.current)),
            100,
          ),
          setTimeout(() => stop('send'), MAX_DURATION_MS - 100),
        ];
      } catch (error) {
        if (currentGeneration !== generation.current) return;
        clearTimers();
        stream.current?.getAudioTracks().forEach((track) => {
          track.enabled = false;
        });
        phaseRef.current = 'idle';
        setPhase('idle');
        if (error.name !== 'AbortError') callbacks.current.onError(microphoneError(error));
      }
    },
    [prepare, stop, clearTimers],
  );

  const release = useCallback(() => {
    stop('cancel');
    generation.current++;
    pendingPermission.current = null;
    clearTimers();
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    phaseRef.current = 'idle';
    setPhase('idle');
    setElapsed(0);
  }, [stop, clearTimers]);

  useEffect(() => {
    const onHidden = () => {
      if (document.hidden) stop('cancel');
    };
    // Mobile operating systems may suspend recording when a tab is backgrounded.
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      document.removeEventListener('visibilitychange', onHidden);
      release();
    };
  }, [release, stop]);

  return { phase, elapsed, prepare, start, stop, release };
}
