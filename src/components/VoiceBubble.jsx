import { useEffect, useRef, useState } from 'react';
import { CheckCheck, CircleAlert, LoaderCircle, Pause, Play, RotateCcw } from 'lucide-react';
import { formatTime, formatDuration } from '../audio.js';
import Waveform from './Waveform.jsx';

export default function VoiceBubble({ message, onRetry, onPlayed }) {
  const audio = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [playbackError, setPlaybackError] = useState('');
  const duration = message.durationMs / 1000;

  useEffect(() => {
    const instance = audio.current;
    const pauseOther = (event) => {
      if (event.detail !== message.id) instance.pause();
    };
    window.addEventListener('hellostranger:play', pauseOther);
    return () => {
      window.removeEventListener('hellostranger:play', pauseOther);
      instance.pause();
    };
  }, [message.id]);

  async function toggle() {
    if (playing) return audio.current.pause();
    try {
      setPlaybackError('');
      // Calling play directly inside this tap respects iOS autoplay restrictions.
      await audio.current.play();
      window.dispatchEvent(new CustomEvent('hellostranger:play', { detail: message.id }));
      onPlayed(message.id);
    } catch {
      setPlaybackError('Playback failed. Tap play to try again, or update your browser.');
    }
  }

  return (
    <div className={`voice-row ${message.mine ? 'mine' : 'theirs'}`}>
      <div className="voice-label">
        {message.mine ? 'YOU' : message.sender || 'STRANGER'}
        {message.unplayed && <span className="unplayed">New</span>}
      </div>
      <div className={`voice-bubble ${message.state === 'failed' ? 'failed' : ''}`}>
        <button
          className="play-button"
          onClick={toggle}
          aria-label={`${playing ? 'Pause' : 'Play'} ${message.mine ? 'your' : "stranger's"} voice message`}
          aria-pressed={playing}
        >
          {playing ? (
            <Pause size={18} fill="currentColor" />
          ) : (
            <Play size={18} fill="currentColor" />
          )}
        </button>
        <div className="audio-progress">
          <Waveform progress={duration ? position / duration : 0} />
          <input
            type="range"
            min="0"
            max={duration || 1}
            step="0.01"
            value={Math.min(position, duration)}
            aria-label="Voice message progress"
            aria-valuetext={`${formatTime(position * 1000)} of ${formatDuration(message.durationMs)}`}
            onChange={(event) => {
              const value = Number(event.target.value);
              audio.current.currentTime = value;
              setPosition(value);
            }}
          />
        </div>
        <span className="audio-duration">{formatDuration(message.durationMs)}</span>
      </div>
      <div className="delivery-state" role={message.state === 'failed' ? 'alert' : undefined}>
        {message.state === 'sending' && (
          <>
            <LoaderCircle size={12} className="spin" /> Sending…
          </>
        )}
        {message.state === 'sent' && message.mine && (
          <>
            <CheckCheck size={13} /> {message.seen ? (message.groupSize === 3 ? 'Seen by ' + message.seen : 'Seen') : 'Sent'}
          </>
        )}
        {message.state === 'failed' && (
          <>
            <CircleAlert size={12} />
            <span>Failed to send</span>
            <button onClick={() => onRetry(message, message.id)}>
              <RotateCcw size={12} /> Retry
            </button>
          </>
        )}
      </div>
      {message.state === 'failed' && <p className="clip-error">{message.error}</p>}
      {playbackError && (
        <p className="clip-error" role="alert">
          {playbackError}
        </p>
      )}
      <audio
        ref={audio}
        src={message.url}
        preload="metadata"
        playsInline
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={() => setPosition(audio.current.currentTime)}
        onEnded={() => {
          setPlaying(false);
          setPosition(0);
          audio.current.currentTime = 0;
        }}
      />
    </div>
  );
}
