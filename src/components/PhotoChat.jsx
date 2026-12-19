import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Image as ImageIcon, X } from 'lucide-react';
import { compressPhoto } from '../photoProtocol.js';

export function PhotoBubble({ message, groupSize, onSeen }) {
  const [opened, setOpened] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [invalid, setInvalid] = useState(false);
  useEffect(() => {
    if (!opened || !loaded || message.mine || message.read) return;
    const mark = () => { if (document.visibilityState === 'visible') onSeen(message.id); };
    mark();
    document.addEventListener('visibilitychange', mark);
    return () => document.removeEventListener('visibilitychange', mark);
  }, [opened, loaded, message.id, message.mine, message.read, onSeen]);
  return (
    <div className={`voice-row ${message.mine ? 'mine' : 'theirs'}`}>
      <div className="voice-label">{message.mine ? 'YOU' : message.sender || 'STRANGER'}</div>
      {message.url && (message.mine || opened ?
        <div className="photo-media">
          {invalid ? <span>Photo could not be opened.</span> :
            <img src={message.url} alt={message.mine ? 'Your photo' : 'Shared photo'}
              onLoad={() => setLoaded(true)} onError={() => setInvalid(true)} />}
        </div> :
        <button type="button" className="photo-hidden" onClick={() => setOpened(true)}>
          <ImageIcon size={26} />
          <span>Photo</span>
          <small>Tap to view</small>
        </button>)}
      {message.mine && <div className="delivery-state" role={message.state === 'failed' ? 'alert' : undefined}>
        {message.state === 'failed' ? message.error || 'Photo failed to send' :
          message.state === 'sending' ? 'Sending photo…' :
          message.seen ? (groupSize === 3 ? 'Seen by ' + message.seen + '/2' : 'Seen') : 'Sent'}
      </div>}
    </div>
  );
}

export function PhotoComposer({ chat, draft, setDraft }) {
  const [open, setOpen] = useState(false);
  const [working, setWorking] = useState(false);
  const [changing, setChanging] = useState(false);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState('');
  const input = useRef(null);
  const generation = useRef(0);
  const { enabled, count, state } = chat.photoStatus;
  const peers = chat.session?.groupSize || 2;
  const available = !!chat.session?.self && typeof RTCPeerConnection === 'function';
  useEffect(() => () => { generation.current++; }, []);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview.url); }, [preview]);
  useEffect(() => {
    if (state !== 'ready') {
      generation.current++;
      setPreview(null);
      setWorking(false);
    }
  }, [state]);
  async function select(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const version = ++generation.current;
    setWorking(true);
    setError('');
    setPreview(null);
    try {
      const blob = await compressPhoto(file);
      if (version === generation.current) setPreview({ blob, url: URL.createObjectURL(blob) });
    } catch (err) {
      if (version === generation.current) setError(err.message || 'Could not open that photo.');
    } finally {
      if (version === generation.current) setWorking(false);
    }
  }
  async function toggle(value) {
    setChanging(true);
    setError('');
    try { await chat.enablePhotos(value); }
    finally { setChanging(false); }
  }
  // Keep the text field focused through a pointer click: the mobile layout
  // changes when the keyboard closes, which can move the button before click.
  const preserveComposerFocus = event => {
    if (document.activeElement?.matches('.text-composer input')) event.preventDefault();
  };
  async function send() {
    if (!preview || chat.photoSending || state !== 'ready') return;
    const blob = preview.blob;
    setPreview(null);
    setOpen(false);
    await chat.sendPhoto(blob);
  }
  return (
    <div className="photo-composer">
      {open && (
        <div className="photo-panel" aria-label="Photo sharing">
          <div className="photo-panel-heading">
            <strong>Photo sharing</strong>
            <button type="button" className="photo-icon" aria-label="Close photo options" onClick={() => { generation.current++; setWorking(false); setPreview(null); setOpen(false); }}><X size={18} /></button>
          </div>
          {!available ? <p>Photo sharing is not available on this connection.</p> : !enabled ? <>
            <p>{count > 0 ? 'A stranger enabled photo sharing. ' : ''}Photos go directly between browsers. Your IP address may be visible to the other participants. Photos are temporary, but anyone can save or screenshot them.</p>
            <button type="button" className="photo-action" disabled={changing || !chat.connected} onClick={() => toggle(true)}>Enable photos</button>
          </> : <>
            <div className="photo-panel-status">
              <span role="status">{state === 'ready' ? 'Ready to send' : state === 'failed' ? 'Direct connection failed. Turn photos off and back on.' : state === 'connecting' ? 'Connecting…' : `Waiting for everyone (${count}/${peers})`}</span>
              <button type="button" className="photo-text-action" disabled={changing} onClick={() => toggle(false)}>Turn off</button>
            </div>
            {state === 'ready' && <>
              <input type="file" accept="image/*" ref={input} onChange={select} hidden />
              {preview ? (
                <div className="photo-preview">
                  <img src={preview.url} alt="Photo preview" />
                  <div>
                    <small>{Math.ceil(preview.blob.size / 1024)} KB · Temporary photo</small>
                    <div className="photo-preview-actions">
                      <button type="button" className="photo-action" disabled={chat.photoSending} onClick={send}>Send photo</button>
                      <button type="button" className="photo-text-action" onClick={() => setPreview(null)}>Remove</button>
                    </div>
                  </div>
                </div>
              ) : <button type="button" className="photo-action" disabled={working || chat.photoSending} onClick={() => input.current?.click()}>{working ? 'Preparing…' : chat.photoSending ? 'Sending…' : 'Choose photo'}</button>}
              <small>300 KB max after compression · clears after 10 min</small>
            </>}
          </>}
          {error && <p role="alert">{error}</p>}
        </div>
      )}
      <form className="text-composer" onSubmit={event => { event.preventDefault(); if (draft.trim()) { chat.sendText(draft); setDraft(''); } }}>
        <button type="button" className={`photo-attach ${open || (count > 0 && !enabled) ? 'photo-active' : ''}`}
          aria-label={count > 0 && !enabled ? 'Photo sharing requested' : 'Photo options'} aria-expanded={open}
          onPointerDown={preserveComposerFocus}
          onClick={() => { if (open) { generation.current++; setPreview(null); setWorking(false); } else if (document.activeElement?.matches('.text-composer input')) document.activeElement.blur(); setOpen(!open); }}>
          <ImageIcon size={21} />
          {count > 0 && !enabled && <span className="photo-request-dot" />}
        </button>
        <input aria-label="Text message" placeholder="Write a message…" maxLength={2000} value={draft} onChange={event => setDraft(event.target.value)} />
        <button type="submit" onPointerDown={preserveComposerFocus} disabled={!draft.trim() || !chat.connected} aria-label="Send text message"><ArrowRight size={20} /></button>
      </form>
    </div>
  );
}
