import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  AudioLines,
  Check,
  CircleAlert,
  Compass,
  Flag,
  Heart,
  Headphones,
  LoaderCircle,
  LockKeyhole,
  Mic,
  MicOff,
  Radio,
  RefreshCw,
  ShieldCheck,
  Shuffle,
  SkipForward,
  Sparkles,
  Square,
  UserRound,
  X,
} from 'lucide-react';
import { useChat } from './hooks/useChat.js';
import { useRecorder } from './hooks/useRecorder.js';
import Waveform from './components/Waveform.jsx';
import VoiceBubble from './components/VoiceBubble.jsx';
import Recorder from './components/Recorder.jsx';
import ReportDialog from './components/ReportDialog.jsx';

const prompts = [
  'What’s a small thing that made your day?',
  'If you could be anywhere right now, where would you go?',
  'What song have you had on repeat lately?',
  'What’s something you’re looking forward to?',
  'What’s your favorite way to spend a quiet Sunday?',
];

function Brand({ onClick }) {
  return (
    <a href="/" className="brand" onClick={onClick}>
      <span className="brand-icon">
        <AudioLines size={24} strokeWidth={2.3} />
      </span>
      hello stranger<span className="brand-period">.</span>
    </a>
  );
}

function Footer() {
  return (
    <footer className="site-footer">
      <span>a little more human.</span>
      <nav aria-label="Footer">
        <a href="/terms">Terms</a>
        <a href="/privacy">Privacy</a>
        <span className="footer-adult">18+ only</span>
      </nav>
      <span className="footer-signoff">
        Made for a moment of connection <Heart size={12} />
      </span>
    </footer>
  );
}

function SafetyNotice() {
  return (
    <p className="safety-notice">
      <ShieldCheck size={15} />
      <span>Do not share personal info. Voice messages are not saved.</span>
    </p>
  );
}

function LegalPage({ privacy }) {
  return (
    <div className="site-shell">
      <header className="site-header">
        <Brand />
        <a href="/" className="text-link">
          <ArrowLeft size={16} /> Back home
        </a>
      </header>
      <main className="legal-page">
        <span className="eyebrow">THE IMPORTANT THINGS</span>
        <h1>{privacy ? 'Your privacy.' : 'A kind space, together.'}</h1>
        <p className="legal-intro">
          {privacy
            ? 'A conversation that stays in the moment.'
            : 'Simple ground rules for a better hello.'}
        </p>
        <p className="placeholder-note">
          Placeholder policy — replace this page with policies for your own service before a public
          launch.
        </p>
        {privacy ? (
          <>
            <h2>Voice messages</h2>
            <p>
              Recordings stay in your browser’s memory and are relayed to your matched stranger. Our
              application does not store audio in a database, in browser storage, or on the server’s
              disk. Clips and their playback URLs are cleared when a conversation ends or you leave
              or refresh the page.
            </p>
            <h2>Connection data</h2>
            <p>
              The server temporarily holds connection IDs, a waiting queue, delivery IDs, and
              IP-based rate limits. Rate-limit records expire after a minute of inactivity.
              Connection data is cleared when you disconnect. We do not require an account, a name,
              or a profile.
            </p>
            <h2>Reports and hosting</h2>
            <p>
              A report logs its selected reason, both connection IDs, and a timestamp. It never
              includes audio. Hosting providers may retain network and application logs under their
              own policies. The operator should specify providers, retention periods, and a privacy
              contact here.
            </p>
            <h2>Know the limits</h2>
            <p>
              Connections use HTTPS in deployment. Voice messages are not end-to-end encrypted: the
              relay processes them in memory, including checking duration. A stranger can record or
              capture what they hear outside this app. Avoid sharing identifying or sensitive
              information.
            </p>
            <h2>Microphone and local storage</h2>
            <p>
              Microphone access is used only for voice notes. There are no advertising or analytics
              integrations and the application does not use cookies or local storage. The age
              confirmation is kept only for the current page session.
            </p>
          </>
        ) : (
          <>
            <h2>Adults only</h2>
            <p>
              You must be at least 18 years old to use Hello Stranger. Checking the age box is a
              self-declaration, not age verification.
            </p>
            <h2>Be respectful</h2>
            <p>
              Do not harass, threaten, discriminate, share illegal content, send unwanted sexual
              content, or expose anyone’s personal information. You are responsible for your
              recordings and for following the laws that apply to you.
            </p>
            <h2>You can leave at any time</h2>
            <p>
              Use Next to meet someone else, End to leave, or Report to submit a reason and end the
              conversation. Reports are logged; this placeholder service has no automated
              moderation, bans, or guaranteed review process.
            </p>
            <h2>Ephemeral does not mean confidential</h2>
            <p>
              The app clears voice notes at the end of a chat. Other people can still capture or
              record them. Do not share personal information or rely on the service for confidential
              or emergency communication.
            </p>
            <h2>Service availability</h2>
            <p>
              This is an experimental service supplied as available. Connections may drop and
              messages may fail. The operator should add their legal identity, contact information,
              applicable jurisdiction, and complete service terms before launch.
            </p>
          </>
        )}
        <a href="/" className="primary-button inline-flex">
          Back to Hello Stranger <ArrowRight size={18} />
        </a>
      </main>
      <Footer />
    </div>
  );
}

function Landing({ chat, adult, setAdult, onStart, cooldown }) {
  return (
    <>
      <section className="landing-hero">
        <div className="hero-copy">
          <div className="eyebrow hero-eyebrow">
            <span className="tiny-line" /> A DIFFERENT WAY TO SAY HELLO
          </div>
          <h1>
            Less scrolling.
            <br />
            More <span className="serif-accent">soul.</span>
          </h1>
          <p className="hero-description">
            A stranger is just a voice you haven’t met yet.
            <br className="desktop-break" /> Send a voice note. Listen. See where it goes.
          </p>
          <div className="hero-tags">
            <span>
              <UserRound size={14} /> Anonymous
            </span>
            <i />
            <span>
              <Mic size={14} /> Voice notes only
            </span>
            <i />
            <span>
              <LockKeyhole size={14} /> Nothing saved
            </span>
          </div>
          <div className="start-block" id="start">
            <label className="age-confirm">
              <input
                type="checkbox"
                checked={adult}
                onChange={(event) => setAdult(event.target.checked)}
              />
              <span className="custom-checkbox">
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
              className="primary-button start-button"
              onClick={onStart}
              disabled={!adult || !chat.connected || chat.busy || cooldown > 0}
            >
              {chat.busy ? (
                <>
                  <LoaderCircle size={20} className="spin" /> Getting ready…
                </>
              ) : (
                <>
                  <Mic size={20} /> {cooldown > 0 ? `Try again in ${cooldown}s` : 'Start'}{' '}
                  <ArrowRight size={20} className="ml-auto" />
                </>
              )}
            </button>
            <p className="start-caption">One voice. One stranger. A fresh perspective.</p>
          </div>
        </div>
        <div className="voice-art" aria-hidden="true">
          <div className="art-topline">
            <span>
              <span className="small-dot" /> A LITTLE MORE HUMAN
            </span>
            <span>VOL. 01</span>
          </div>
          <div className="orbit orbit-one" />
          <div className="orbit orbit-two" />
          <div className="orbit orbit-three" />
          <div className="art-grain" />
          <div className="floating-note note-left">
            <AudioLines size={20} />
            <span>
              Every voice
              <br />
              <strong>has a story.</strong>
            </span>
          </div>
          <div className="mic-orb">
            <Mic size={73} strokeWidth={1.25} />
            <span className="orb-spark">
              <Sparkles size={20} />
            </span>
          </div>
          <div className="floating-note note-right">
            <span className="note-wave">
              <Waveform />
            </span>
            <span>Take your time.</span>
          </div>
          <div className="art-caption">
            <span className="art-small">PRESS RECORD. BE YOURSELF.</span>
            <p>
              Good things start
              <br />
              with a little <em>hello.</em>
            </p>
          </div>
          <div className="art-bottomline">
            <span>JUST VOICE. JUST YOU.</span>
            <ArrowDown size={15} />
          </div>
        </div>
      </section>
      <div className="landing-safety">
        <SafetyNotice />
        <span>
          <Headphones size={14} /> Headphones make it better
        </span>
      </div>
      <section className="how-section" id="how-it-works" aria-labelledby="how-title">
        <div className="how-heading">
          <span className="eyebrow">A HELLO, WITHOUT THE HASSLE</span>
          <h2 id="how-title">A connection in three little steps.</h2>
        </div>
        <div className="step-grid">
          <article>
            <span className="step-number">01</span>
            <div>
              <span className="step-icon">
                <Shuffle size={20} />
              </span>
              <h3>Meet someone new</h3>
              <p>
                We’ll pair you with a random stranger. <br />
                An open mind is all you need.
              </p>
            </div>
          </article>
          <article>
            <span className="step-number">02</span>
            <div>
              <span className="step-icon">
                <AudioLines size={20} />
              </span>
              <h3>Let your voice do the talking</h3>
              <p>
                Send voice notes, up to 60 seconds. <br />
                Listen and reply at your own pace.
              </p>
            </div>
          </article>
          <article>
            <span className="step-number">03</span>
            <div>
              <span className="step-icon">
                <Compass size={20} />
              </span>
              <h3>Stay a while. Or wander on.</h3>
              <p>
                Enjoy the conversation, or tap Next. <br />
                There’s always another hello.
              </p>
            </div>
          </article>
        </div>
      </section>
    </>
  );
}

function StatusScreen({ chat, onFind, onEnd, cooldown }) {
  const waiting = chat.status === 'waiting';
  const permission = chat.status === 'permission';
  const denied = chat.status === 'mic-denied';
  return (
    <section className="status-screen" aria-live="polite">
      <div className={`status-orb ${waiting ? 'searching' : ''}`}>
        {waiting ? (
          <Radio size={45} strokeWidth={1.3} />
        ) : permission ? (
          <Mic size={45} strokeWidth={1.3} />
        ) : denied ? (
          <MicOff size={45} strokeWidth={1.3} />
        ) : (
          <AudioLines size={45} strokeWidth={1.3} />
        )}
      </div>
      <span className="eyebrow">
        {waiting
          ? 'A NEW HELLO IS ON ITS WAY'
          : permission
            ? 'FIRST, A LITTLE PERMISSION'
            : denied
              ? 'LET’S GET YOU CONNECTED'
              : 'EVERY CONVERSATION IS A MOMENT'}
      </span>
      <h1>
        {waiting
          ? 'Finding a stranger...'
          : permission
            ? 'Your voice belongs here.'
            : denied
              ? 'We need your microphone.'
              : chat.notice === 'Stranger left'
                ? 'Stranger left'
                : 'A moment, well spent.'}
      </h1>
      <p>
        {waiting
          ? 'Make yourself comfortable. We’ll connect you with someone as soon as they arrive.'
          : permission
            ? 'Choose Allow in your browser’s microphone prompt. You’ll only record when you press the mic button.'
            : denied
              ? 'Allow microphone access to send voice notes. You’re always in control of when you record.'
              : chat.notice ||
                'Your voice notes have been cleared. There’s a new conversation waiting to happen.'}
      </p>
      {waiting && (
        <div className="waiting-dots" aria-label="Waiting">
          <i />
          <i />
          <i />
        </div>
      )}
      {denied && (
        <div className="mic-help">
          <h2>How to enable your microphone</h2>
          <p>
            <strong>Chrome / Android:</strong> Tap the icon beside the address → Permissions →
            Microphone → Allow. Reload if needed.
          </p>
          <p>
            <strong>Safari / iPhone:</strong> Open the page menu beside the address → Website
            Settings → Microphone → Allow. Also check Settings → Apps → Safari → Microphone.
          </p>
          <p>
            If no prompt appears, open this page directly in Safari or Chrome over HTTPS and check
            your device’s microphone privacy settings.
          </p>
        </div>
      )}
      {!waiting && !permission && (
        <button
          className="primary-button"
          onClick={onFind}
          disabled={!chat.connected || chat.busy || cooldown > 0}
        >
          {chat.busy ? <LoaderCircle className="spin" size={18} /> : <Shuffle size={18} />}
          {cooldown > 0
            ? `Try again in ${cooldown}s`
            : denied
              ? 'Try microphone again'
              : 'Find new stranger'}
          <ArrowRight size={18} />
        </button>
      )}
      <button className="text-link status-back" onClick={onEnd}>
        {waiting || permission ? <X size={16} /> : <ArrowLeft size={16} />}
        {waiting || permission ? 'Cancel' : 'Back home'}
      </button>
      {waiting && (
        <p className="waiting-footnote">
          Matching requires another person online with a compatible browser.
        </p>
      )}
    </section>
  );
}

function ChatScreen({ chat, recorder, onNext, onEnd, onReport }) {
  const [prompt, setPrompt] = useState(0);
  const bottom = useRef(null);
  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [chat.messages.length, chat.peerRecording]);
  return (
    <main className="chat-layout">
      <aside className="chat-aside">
        <span className="eyebrow">A CHANCE CONNECTION</span>
        <h1>
          Someone new.
          <br />
          <span className="serif-accent">Something real.</span>
        </h1>
        <p>
          Take a breath. Be curious.
          <br />
          You’ve already got one thing in common: you’re both here.
        </p>
        <div className="prompt-card">
          <span>
            <Sparkles size={15} /> NEED AN ICEBREAKER?
          </span>
          <p>“{prompts[prompt]}”</p>
          <button onClick={() => setPrompt((prompt + 1) % prompts.length)}>
            <RefreshCw size={14} /> Another thought
          </button>
        </div>
        <div className="aside-bottom">
          <ShieldCheck size={21} />
          <p>
            Keep it kind.
            <br />
            <span>There’s a person on the other side.</span>
          </p>
        </div>
      </aside>
      <section className="chat-panel" aria-label="Voice conversation">
        <header className="chat-header">
          <div className="stranger-avatar">
            <UserRound size={23} />
            <span />
          </div>
          <div className="stranger-title">
            <h2>A new stranger</h2>
            <p>
              <span className="small-dot" /> Connected · voice notes only
            </p>
          </div>
          <div className="chat-actions">
            <button onClick={onNext} disabled={chat.busy} className="next-button">
              <SkipForward size={16} />
              <span>Next</span>
            </button>
            <button
              onClick={onReport}
              disabled={chat.busy}
              className="icon-button"
              aria-label="Report stranger"
              title="Report stranger"
            >
              <Flag size={17} />
            </button>
            <button onClick={onEnd} className="end-button" aria-label="End conversation">
              <Square size={14} />
              <span>End</span>
            </button>
          </div>
        </header>
        <div
          className="conversation-scroll"
          role="log"
          aria-label="Voice messages"
          aria-live="polite"
          aria-relevant="additions"
        >
          <div className="connection-divider">
            <span />
            <p>
              <LockKeyhole size={12} /> JUST THE TWO OF YOU
            </p>
            <span />
          </div>
          {chat.messages.length === 0 && (
            <div className="chat-empty">
              <div className="empty-wave">
                <Waveform />
              </div>
              <h3>A little hello goes a long way.</h3>
              <p>
                Be the first to send a voice note.
                <br />
                Your conversation starts with you.
              </p>
            </div>
          )}
          {chat.messages.map((message) => (
            <VoiceBubble
              key={message.id}
              message={message}
              onRetry={chat.send}
              onPlayed={chat.played}
            />
          ))}
          {chat.peerRecording && (
            <div className="peer-recording" role="status">
              <Waveform animated />
              <span>Stranger is recording...</span>
            </div>
          )}
          <div ref={bottom} />
        </div>
        <Recorder
          recorder={recorder}
          mimeType={chat.session?.recordingMimeType}
          disabled={chat.busy || !chat.connected}
        />
        <div className="chat-safety">
          <SafetyNotice />
        </div>
      </section>
    </main>
  );
}

export default function App() {
  if (window.location.pathname === '/terms' || window.location.pathname === '/privacy') {
    return <LegalPage privacy={window.location.pathname === '/privacy'} />;
  }
  return <ChatApp />;
}

function ChatApp() {
  const chat = useChat();
  const recorder = useRecorder({
    onClip: chat.send,
    onRecording: chat.recording,
    onError: chat.setError,
  });
  chat.resetAudio.current = recorder.release;
  const [adult, setAdult] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (chat.retryAt <= Date.now()) return;
    setNow(Date.now());
    const interval = setInterval(() => {
      const currentTime = Date.now();
      setNow(currentTime);
      if (currentTime >= chat.retryAt) clearInterval(interval);
    }, 500);
    return () => clearInterval(interval);
  }, [chat.retryAt]);
  useEffect(() => {
    if (chat.status !== 'matched') setReportOpen(false);
  }, [chat.status]);
  const cooldown = Math.max(0, Math.ceil((chat.retryAt - now) / 1000));
  const isLanding = chat.status === 'landing';
  const isMatched = chat.status === 'matched';
  const find = (next = false) => {
    if (adult) chat.find(recorder.prepare, next);
  };

  return (
    <div className={`site-shell ${isMatched ? 'in-chat' : ''}`}>
      <header className="site-header">
        <Brand
          onClick={(event) => {
            event.preventDefault();
            chat.end();
          }}
        />
        <nav className="header-links" aria-label="Main">
          <a href={isLanding ? '#how-it-works' : '/#how-it-works'}>How it works</a>
          <a href="/privacy">
            Your privacy <ArrowRight size={12} />
          </a>
        </nav>
        <div className="online-badge" aria-live="polite">
          <span className={`online-dot ${chat.connected ? 'is-online' : ''}`} />
          <span>
            {chat.connected && chat.online !== null ? (
              <>
                <strong>{chat.online}</strong> people online
              </>
            ) : (
              'Connecting…'
            )}
          </span>
        </div>
      </header>
      {chat.error && (
        <div className="error-banner" role="alert">
          <CircleAlert size={18} />
          <span>{chat.error}</span>
          <button
            className="icon-button"
            aria-label="Dismiss notice"
            onClick={() => chat.setError('')}
          >
            <X size={16} />
          </button>
        </div>
      )}
      {isLanding ? (
        <main>
          <Landing
            chat={chat}
            adult={adult}
            setAdult={setAdult}
            onStart={() => find()}
            cooldown={cooldown}
          />
        </main>
      ) : isMatched ? (
        <ChatScreen
          chat={chat}
          recorder={recorder}
          onNext={() => find(true)}
          onEnd={chat.end}
          onReport={() => {
            recorder.stop('cancel');
            setReportOpen(true);
          }}
        />
      ) : (
        <main>
          <StatusScreen chat={chat} onFind={() => find()} onEnd={chat.end} cooldown={cooldown} />
        </main>
      )}
      {!isMatched && <Footer />}
      <ReportDialog
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        onReport={chat.report}
        busy={chat.busy}
      />
    </div>
  );
}
