import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  AudioLines,
  CircleAlert,
  Flag,
  Heart,
  LoaderCircle,
  LockKeyhole,
  Mic,
  MicOff,
  Radio,
  ShieldCheck,
  Shuffle,
  SkipForward,
  Square,
  UserRound,
  X,
} from 'lucide-react';
import { useChat } from './hooks/useChat.js';
import { useRecorder } from './hooks/useRecorder.js';
import Waveform from './components/Waveform.jsx';
import VoiceBubble from './components/VoiceBubble.jsx';
import { PhotoBubble, PhotoComposer } from './components/PhotoChat.jsx';
import './photos.css';
import Recorder from './components/Recorder.jsx';
import ReportDialog from './components/ReportDialog.jsx';
import Landing from './components/Landing.jsx';
import OnlineStatus from './components/OnlineStatus.jsx';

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
      <span>Do not share personal info. Messages are not saved.</span>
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
            <h2>Optional photo sharing</h2>
            <p>
              Photos are compressed and relayed temporarily through the server without permanent storage. They expire after ten minutes or when the chat ends. Other people may still save or screenshot photos.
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
              messages, photos, and recordings and for following the laws that apply to you.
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
          ? 'Waiting for someone to join.'
          : permission
            ? 'Tap Allow to use your microphone.'
            : denied
              ? 'Allow microphone access, then try again.'
              : chat.notice || 'Your messages have been cleared.'}
      </p>
      {waiting && (
        <div className="waiting-dots" aria-label="Waiting">
          <i />
          <i />
          <i />
        </div>
      )}
      {denied && (
        <details className="mic-help">
          <summary>Microphone settings</summary>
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
        </details>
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
    </section>
  );
}

function ChatScreen({ chat, recorder, onNext, onEnd, onReport }) {
  const bottom = useRef(null);
  const [draft, setDraft] = useState('');
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const panel = useRef(null);
  useEffect(() => {
    const viewport = window.visualViewport;
    const resize = () => {
      const height = viewport?.height || window.innerHeight;
      const shell = panel.current?.closest('.in-chat');
      shell?.style.setProperty('--chat-viewport', height + 'px');
      shell?.style.setProperty('--chat-top', (viewport?.offsetTop || 0) + 'px');
      setKeyboardOpen(window.innerHeight - height > 120 || document.activeElement?.matches('.text-composer input'));
    };
    resize();
    document.documentElement.classList.add('chat-locked');
    viewport?.addEventListener('scroll', resize);
    viewport?.addEventListener('resize', resize);
    window.addEventListener('resize', resize);
    document.addEventListener('focusin', resize);
    document.addEventListener('focusout', resize);
    return () => {
      document.documentElement.classList.remove('chat-locked');
      viewport?.removeEventListener('scroll', resize);
      viewport?.removeEventListener('resize', resize);
      window.removeEventListener('resize', resize);
      document.removeEventListener('focusin', resize);
      document.removeEventListener('focusout', resize);
    };
  }, []);
  useEffect(() => {
    const mark = () => { if (document.visibilityState === 'visible') chat.messages.filter(m => m.kind === 'text' && !m.mine && !m.read).forEach(m => chat.played(m.id)); };
    mark();
    document.addEventListener('visibilitychange', mark);
    return () => document.removeEventListener('visibilitychange', mark);
  }, [chat.messages, chat.played]);
  useEffect(() => {
    const list = bottom.current?.parentElement;
    if (list) list.scrollTop = list.scrollHeight;
  }, [chat.messages.length, chat.peerRecording]);
  return (
    <main className="chat-layout">
      <section ref={panel} className={`chat-panel ${keyboardOpen ? "keyboard-open" : ""}`} aria-label="Conversation">
        <header className="chat-header">
          <div className="stranger-avatar">
            <UserRound size={23} />
            <span />
          </div>
          <div className="stranger-title">
            <h2>{chat.session?.groupSize > 2 ? 'Group conversation' : 'A new stranger'}</h2>
            <p>
              <span className="small-dot" /> {chat.connected ? 'Connected' : chat.connectionState} · {chat.session?.groupSize || 2} people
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
          aria-label="Messages"
          aria-live="polite"
          aria-relevant="additions"
        >
          <div className="connection-divider">
            <span />
            <p>
              <LockKeyhole size={12} /> {chat.session?.groupSize > 2 ? 'GROUP CONVERSATION' : 'JUST THE TWO OF YOU'}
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
                Send a message or a voice note.
                <br />
                Your conversation starts with you.
              </p>
            </div>
          )}
          {chat.messages.map((message) => (
            message.kind === 'photo' ? <PhotoBubble key={message.id} message={message} groupSize={chat.session?.groupSize} onSeen={chat.played} onRetry={chat.sendPhoto} /> : message.kind === 'text' ? <div key={message.id} className={`voice-row ${message.mine ? 'mine' : 'theirs'}`}>
              <div className="voice-label">{message.mine ? 'YOU' : message.sender || 'STRANGER'}</div>
              <div className="text-bubble">{message.text}</div>
              {message.mine && <div className="delivery-state">{message.seen ? (chat.session?.groupSize > 2 ? 'Seen by ' + message.seen : 'Seen') : message.state === 'sent' ? 'Sent' : message.state === 'failed' ? <button onClick={() => chat.sendText(message.text, message.id)}>Failed · Retry</button> : 'Sending…'}</div>}
            </div> : <VoiceBubble
              key={message.id}
              message={{ ...message, groupSize: chat.session?.groupSize }}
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
        <PhotoComposer chat={chat} draft={draft} setDraft={setDraft} recorder={recorder} />
        <div className="legacy-recorder"><Recorder
          recorder={recorder}
          mimeType={chat.session?.recordingMimeType}
          disabled={chat.busy || !chat.connected}
        /></div>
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
    <div
      className={`site-shell ${isMatched ? 'in-chat' : isLanding ? 'home-page' : 'status-page'}`}
    >
      <header className="site-header">
        <Brand
          onClick={(event) => {
            event.preventDefault();
            chat.end();
          }}
        />
        <OnlineStatus
          connected={chat.connected}
          online={chat.online}
          connectionState={chat.connectionState}
        />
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
          key={chat.session?.sessionId}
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

