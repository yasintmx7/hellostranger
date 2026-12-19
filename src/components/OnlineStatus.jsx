import { LoaderCircle } from 'lucide-react';

export default function OnlineStatus({ connected, online, connectionState }) {
  const connecting = ['connecting', 'reconnecting'].includes(connectionState);
  return (
    <div
      className={`online-badge ${connected ? 'ready' : ''}`}
      role="status"
      aria-label="Connection status"
    >
      {connecting ? (
        <LoaderCircle size={12} className="spin" />
      ) : (
        <span className={`online-dot ${connected ? 'is-online' : ''}`} />
      )}
      <span>
        {connected && online !== null ? (
          <>
            <strong>{online}</strong> {online === 1 ? 'person' : 'people'} online
          </>
        ) : connecting ? (
          'Connecting…'
        ) : (
          'Chat offline'
        )}
      </span>
    </div>
  );
}
