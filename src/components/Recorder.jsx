import { Mic, Square, X } from 'lucide-react';
import { useRef } from 'react';
import { formatTime } from '../audio.js';
import Waveform from './Waveform.jsx';

export default function Recorder({ recorder, mimeType, disabled }) {
  const gesture = useRef(null);
  const isRecording = recorder.phase === 'recording';
  const isStarting = recorder.phase === 'starting';
  const finishing = recorder.phase === 'finishing';

  function pointerDown(event) {
    // A second finger must not end a recording held by the first finger.
    if (event.isPrimary === false || event.button !== 0 || disabled || finishing) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    if (isRecording) {
      gesture.current = null;
      recorder.stop('send');
      return;
    }
    if (isStarting) return;
    gesture.current = { startedAt: performance.now(), pointerId: event.pointerId };
    recorder.start(mimeType);
  }
  function pointerUp(event) {
    if (!gesture.current || gesture.current.pointerId !== event.pointerId) return;
    const held = performance.now() - gesture.current.startedAt >= 250;
    gesture.current = null;
    if (held) recorder.stop('send');
  }

  return (
    <div className={`recorder ${isRecording ? 'is-recording' : ''}`}>
      {isRecording ? (
        <div className="recording-meter" role="status">
          <span className="recording-dot" />
          <span className="recording-clock">{formatTime(recorder.elapsed)}</span>
          <Waveform animated />
          <span className="recording-limit">1:00 max</span>
        </div>
      ) : (
        <p className="recorder-hint">
          {isStarting
            ? 'Getting your microphone ready…'
            : finishing
              ? 'Preparing your voice note…'
              : 'Something on your mind? Say hello.'}
        </p>
      )}
      <div className="record-controls">
        <div className="recorder-side">
          {isRecording && (
            <button
              className="cancel-recording"
              onClick={() => {
                gesture.current = null;
                recorder.stop('cancel');
              }}
            >
              <X size={17} /> Cancel
            </button>
          )}
        </div>
        <button
          className={`mic-button ${isRecording ? 'active' : ''}`}
          aria-label={isRecording ? 'Stop and send voice message' : 'Record voice message'}
          aria-pressed={isRecording}
          aria-busy={isStarting || finishing}
          disabled={disabled || isStarting || finishing}
          onPointerDown={pointerDown}
          onPointerUp={pointerUp}
          onPointerCancel={(event) => {
            if (event.isPrimary === false) return;
            gesture.current = null;
            recorder.stop('cancel');
          }}
          onContextMenu={(event) => event.preventDefault()}
          onClick={(event) => {
            if (event.detail === 0) isRecording ? recorder.stop('send') : recorder.start(mimeType);
          }}
        >
          {isRecording ? (
            <Square size={24} fill="currentColor" />
          ) : (
            <Mic size={30} strokeWidth={1.75} />
          )}
        </button>
        <div className="recorder-side">
          <span className="max-duration">{isRecording ? 'Tap to send' : '60 sec max'}</span>
        </div>
      </div>
      <p className="record-instruction">
        {isRecording
          ? 'Release to send · or tap the stop button'
          : 'Hold to record · or tap to start & stop'}
      </p>
    </div>
  );
}
