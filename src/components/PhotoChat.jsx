import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Image as ImageIcon, X, Mic, Square, Send, ChevronLeft, Trash2 } from 'lucide-react';
import { compressPhoto } from '../photoProtocol.js';

export function PhotoBubble({ message, groupSize, onSeen, onRetry }) {
  const [expanded, setExpanded] = useState(false);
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
            <img onClick={() => setExpanded(true)} src={message.url} alt={message.mine ? 'Your photo' : 'Shared photo'}
              onLoad={() => setLoaded(true)} onError={() => setInvalid(true)} />}
        </div> :
        <button type="button" className="photo-hidden" onClick={() => setOpened(true)}>
          <ImageIcon size={26} />
          <span>Photo</span>
          <small>Tap to view</small>
        </button>)}
      {message.mine && <div className="delivery-state" role={message.state === 'failed' ? 'alert' : undefined}>
        {message.state === 'failed' ? <button disabled={!message.blob} onClick={() => onRetry(message.blob,message.id)}>Failed · Retry</button> :
          message.state === 'sending' ? 'Sending photo…' :
          message.seen ? (groupSize > 2 ? 'Seen by ' + message.seen + '/' + (groupSize-1) : 'Seen') : 'Sent'}
      </div>}
      {expanded && message.url && <div className="photo-lightbox" role="dialog" aria-label="Full screen photo" onClick={() => setExpanded(false)}><button aria-label="Close photo" onClick={() => setExpanded(false)}><X /></button><img src={message.url} alt="Full screen photo" onClick={event => event.stopPropagation()} /></div>}
    </div>
  );
}

export function PhotoComposer({ chat, draft, setDraft, recorder }) {
  const [open, setOpen] = useState(false);
  const [working, setWorking] = useState(false);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState('');
  const gesture = useRef(null);
  const [drag, setDrag] = useState(0);
  function voiceDown(event) {
    if (!event.isPrimary || event.button !== 0) return;
    if (recorder.phase === 'recording') { recorder.stop('send'); return; }
    if (recorder.phase !== 'idle') return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    gesture.current = { id:event.pointerId, x:event.clientX, start:performance.now(), cancelled:false };
    recorder.start(chat.session?.recordingMimeType);
  }
  function voiceMove(event) {
    const g = gesture.current;
    if (!g || g.id !== event.pointerId || g.cancelled) return;
    const distance = Math.max(0,g.x-event.clientX);
    setDrag(Math.min(100,distance));
    if (distance >= 85) { g.cancelled=true; recorder.stop('cancel'); }
  }
  function voiceUp(event, cancel=false) {
    const g = gesture.current;
    if (!g || g.id !== event.pointerId) return;
    gesture.current=null;
    setDrag(0);
    if (cancel || g.cancelled) recorder.stop('cancel');
    else if (performance.now()-g.start >= 250) recorder.stop('send');
  }
  const input = useRef(null);
  const generation = useRef(0);
  const { state } = chat.photoStatus;
  const available = !!chat.session && chat.connected;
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
      <input type="file" accept="image/*" ref={input} onChange={select} hidden />
      {open && (
        <div className="photo-panel" aria-label="Photo sharing">
          <div className="photo-panel-heading">
            <strong>Photo sharing</strong>
            <button type="button" className="photo-icon" aria-label="Close photo options" onClick={() => { generation.current++; setWorking(false); setPreview(null); setOpen(false); }}><X size={18} /></button>
          </div>
          {!available ? <p>Photo sharing is not available on this connection.</p> : <>
            <p>Photos are temporary. Anyone can save or screenshot them.</p>
            {state === 'ready' && <>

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
      {['starting','recording'].includes(recorder.phase) && <div className="inline-recording"><button type="button" aria-label="Cancel recording" onClick={() => recorder.stop("cancel")}><Trash2 size={19}/></button><span className="recording-dot"/><strong>{Math.floor(recorder.elapsed/60000)}:{String(Math.floor(recorder.elapsed/1000)%60).padStart(2,'0')}</strong><span className="slide-cancel" style={{transform:'translateX(-'+drag/3+'px)'}}><ChevronLeft size={16}/> Slide to cancel</span><button type="button" aria-label="Send recording" onClick={() => recorder.stop("send")}><Send size={19}/></button></div>}
      <form className="text-composer" onSubmit={event => { event.preventDefault(); if (draft.trim()) { chat.sendText(draft); setDraft(''); } }}>
        <button type="button" className={`photo-attach ${open ? 'photo-active' : ''}`}
          aria-label="Photo options" aria-expanded={open}
          onPointerDown={preserveComposerFocus}
          onClick={() => { if (!available || state !== "ready") return; setOpen(true); input.current?.click(); }}>
          <ImageIcon size={21} />
        </button>
        <input enterKeyHint="send" aria-label="Text message" placeholder="Write a message…" maxLength={2000} value={draft} onChange={event => setDraft(event.target.value)} />
        {draft.trim() ? <button type="submit" onPointerDown={preserveComposerFocus} disabled={!chat.connected} aria-label="Send text message"><Send size={19} /></button> : <button type="button" className="composer-mic" disabled={!chat.connected || recorder.phase === 'finishing'} aria-label={recorder.phase === 'recording' ? 'Send voice message' : 'Record voice message'} onPointerDown={voiceDown} onPointerMove={voiceMove} onPointerUp={voiceUp} onPointerCancel={event => voiceUp(event,true)} onContextMenu={event => event.preventDefault()} onClick={event => { if (event.detail === 0) { if (recorder.phase === 'recording') recorder.stop('send'); else recorder.start(chat.session?.recordingMimeType); } else if (recorder.phase === 'recording' && !gesture.current && !event.currentTarget.dataset.held) { /* pointer gesture handles recording */ } }}>{recorder.phase === 'recording' ? <Square size={18}/> : <Mic size={20}/>}</button>}
      </form>
    </div>
  );
}
