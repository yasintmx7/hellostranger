import {
  ArrowDown,
  ArrowRight,
  AudioLines,
  Check,
  Headphones,
  LoaderCircle,
  LockKeyhole,
  Mic,
  Play,
  RefreshCw,
  ShieldCheck,
  Shuffle,
  UserRound,
} from 'lucide-react';
import Waveform from './Waveform.jsx';

// An illustration, not fake messages or a live conversation.
function VoicePreview() {
  return (
    <div className="home-preview" aria-hidden="true">
      <div className="preview-top">
        <span>
          <AudioLines size={15} /> VOICE NOTES ONLY
        </span>
        <span>60 sec max</span>
      </div>
      <div className="preview-scene">
        <div className="preview-orbit" />
        <div className="preview-emblem">
          <Mic size={46} strokeWidth={1.4} />
        </div>
        <div className="preview-note stranger-note">
          <div className="preview-note-label">
            <span className="preview-avatar">
              <UserRound size={13} />
            </span>{' '}
            Someone new <span className="preview-new-dot" />
          </div>
          <div className="preview-note-audio">
            <span className="preview-play">
              <Play size={14} fill="currentColor" />
            </span>
            <Waveform />
            <span>0:12</span>
          </div>
        </div>
        <div className="preview-note your-note">
          <div className="preview-note-audio">
            <span className="preview-play">
              <Play size={14} fill="currentColor" />
            </span>
            <Waveform />
            <span>0:08</span>
          </div>
          <span className="preview-sent">
            <Check size={11} /> A little hello, from you
          </span>
        </div>
      </div>
      <div className="preview-caption">
        <h2>
          A little hello.
          <br />
          <em>A whole new perspective.</em>
        </h2>
        <p>Listen. Reply. Take your time.</p>
      </div>
      <div className="preview-bottom">
        <LockKeyhole size={12} />
        <span>One conversation. Just the two of you.</span>
      </div>
    </div>
  );
}

function ConnectionHelp({ chat, adult, cooldown }) {
  if (chat.connectionState === 'unavailable')
    return (
      <p className="home-connection" role="status">
        Chat is currently unavailable. Please check back later.
      </p>
    );
  if (['offline', 'reconnecting'].includes(chat.connectionState))
    return (
      <div className="home-connection connection-retry" role="status">
        <span>We couldn’t reach the chat room.</span>
        <button onClick={chat.retryConnection}>
          <RefreshCw size={13} /> Retry
        </button>
      </div>
    );
  if (!chat.connected)
    return (
      <p className="home-connection" role="status">
        <LoaderCircle size={13} className="spin" /> Connecting to the chat room…
      </p>
    );
  if (cooldown > 0)
    return (
      <p className="home-connection" role="status">
        Take a short break. You can try again in {cooldown}s.
      </p>
    );
  return (
    <p className="home-connection">
      <ShieldCheck size={13} />
      {adult ? 'You’ll be asked to allow your microphone.' : 'Confirm you’re 18+ to get started.'}
    </p>
  );
}

export default function Landing({ chat, adult, setAdult, onStart, cooldown }) {
  const retrying = ['offline', 'reconnecting'].includes(chat.connectionState);
  const unavailable = chat.connectionState === 'unavailable';
  const connecting = !chat.connected && !retrying && !unavailable;
  const disabled = !adult || !chat.connected || chat.busy || cooldown > 0;

  return (
    <>
      <section className="home-hero" aria-labelledby="home-title">
        <div className="home-copy">
          <span className="home-eyebrow">
            <span /> A CHANCE TO CONNECT
          </span>
          <h1 id="home-title">
            A new voice.
            <br />A real <em>connection.</em>
          </h1>
          <p className="home-description">
            Meet someone new, one voice note at a time.
            <br className="home-desktop-break" /> A little curiosity can go a long way.
          </p>
          <div className="home-benefits">
            <span>
              <UserRound size={15} /> Anonymous
            </span>
            <span>
              <Mic size={15} /> Voice notes only
            </span>
            <span>
              <LockKeyhole size={15} /> Nothing saved
            </span>
          </div>
          <div className="home-start" id="start">
            <label className="home-consent">
              <input
                type="checkbox"
                checked={adult}
                onChange={(event) => setAdult(event.target.checked)}
              />
              <span className="home-checkbox">
                <Check size={13} />
              </span>
              <span>
                I’m 18 or older and agree to the{' '}
                <a href="/terms" onClick={(event) => event.stopPropagation()}>
                  Terms
                </a>
                .
              </span>
            </label>
            <button
              className="primary-button home-start-button"
              onClick={onStart}
              disabled={disabled}
              aria-describedby="start-guidance"
            >
              {connecting || chat.busy ? (
                <LoaderCircle size={19} className="spin" />
              ) : (
                <Mic size={19} />
              )}
              <span>
                {unavailable
                  ? 'Chat unavailable'
                  : connecting
                    ? 'Connecting…'
                    : cooldown > 0
                      ? `Try again in ${cooldown}s`
                      : 'Start'}
              </span>
              <ArrowRight size={19} />
            </button>
            <div id="start-guidance">
              <ConnectionHelp chat={chat} adult={adult} cooldown={cooldown} />
            </div>
          </div>
        </div>
        <VoicePreview />
      </section>
      <div className="home-safety">
        <p>
          <ShieldCheck size={16} />
          <span>Do not share personal info. Voice messages are not saved.</span>
        </p>
        <span>
          <Headphones size={15} /> Better with headphones
        </span>
      </div>
      <section className="home-how" id="how-it-works" aria-labelledby="home-how-title">
        <div className="home-how-heading">
          <div>
            <span className="home-eyebrow">KEEP IT SIMPLE</span>
            <h2 id="home-how-title">Three steps. A fresh perspective.</h2>
          </div>
          <a href="#start">
            Your next hello <ArrowDown size={15} />
          </a>
        </div>
        <div className="home-steps">
          <article>
            <span className="home-step-icon">
              <Shuffle size={21} />
            </span>
            <span className="home-step-number">01</span>
            <h3>Meet a stranger</h3>
            <p>We’ll connect you with someone new. Bring an open mind.</p>
          </article>
          <article>
            <span className="home-step-icon">
              <AudioLines size={21} />
            </span>
            <span className="home-step-number">02</span>
            <h3>Send a little hello</h3>
            <p>Record a voice note, up to 60 seconds. Listen and reply at your pace.</p>
          </article>
          <article>
            <span className="home-step-icon">
              <ArrowRight size={21} />
            </span>
            <span className="home-step-number">03</span>
            <h3>See where it goes</h3>
            <p>Stay for the conversation, or tap Next for another chance encounter.</p>
          </article>
        </div>
      </section>
    </>
  );
}
