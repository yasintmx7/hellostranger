import { ArrowRight, Check, LoaderCircle, Mic, RefreshCw, ShieldCheck, Users, UserRound } from 'lucide-react';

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
        <span>Couldn’t connect.</span>
        <button onClick={chat.retryConnection}>
          <RefreshCw size={13} /> Retry
        </button>
      </div>
    );
  if (!chat.connected)
    return (
      <p className="home-connection" role="status">
        <LoaderCircle size={13} className="spin" /> Connecting…
      </p>
    );
  if (cooldown > 0)
    return (
      <p className="home-connection" role="status">
        Try again in {cooldown}s.
      </p>
    );
  return (
    <p className="home-connection">
      {adult ? 'Allow your microphone when prompted.' : 'Confirm you’re 18+ to start.'}
    </p>
  );
}

export default function Landing({ chat, adult, setAdult, onStart, cooldown }) {
  const unavailable = chat.connectionState === 'unavailable';
  const connecting =
    !chat.connected && !['offline', 'reconnecting', 'unavailable'].includes(chat.connectionState);
  return (
    <section className="home-screen" aria-labelledby="home-title">
      <div className="home-welcome">
        <span className="home-mark" aria-hidden="true">
          <Mic size={35} strokeWidth={1.5} />
        </span>
        <h1 id="home-title">Say hello, stranger.</h1>
        <p className="home-tagline">New people. Real conversations. No profiles.</p>
        <div className="home-start">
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
          <div className="chat-mode premium-group-picker" aria-label="Conversation size">
            {[2, 10].map(size => <button key={size} type="button" aria-pressed={chat.groupSize === size} onClick={() => chat.setGroupSize(size)}>{size === 2 ? <UserRound size={19}/> : <Users size={19}/>}<span><strong>{size === 2 ? 'One-to-one' : 'Group of 10'}</strong><small>{size === 2 ? 'Private conversation' : 'Meet more people'}</small></span></button>)}
          </div>
          <button
            className="primary-button home-start-button"
            onClick={onStart}
            disabled={!adult || !chat.connected || chat.busy || cooldown > 0}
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
                    ? 'Please wait'
                    : chat.groupSize === 2 ? 'Find a stranger' : 'Find a group'}
            </span>
            <ArrowRight size={19} />
          </button>
          <div id="start-guidance">
            <ConnectionHelp chat={chat} adult={adult} cooldown={cooldown} />
          </div>
        </div>
      </div>
      <p className="home-safety-line">
        <ShieldCheck size={14} />
        <span>Do not share personal info. Messages are not saved.</span>
      </p>
    </section>
  );
}
