import { useEffect, useRef, useState } from 'react';
import { Flag, LoaderCircle, X } from 'lucide-react';

const reasons = [
  ['harassment', 'Harassment or bullying'],
  ['sexual-content', 'Unwanted sexual content'],
  ['hate', 'Hate or discrimination'],
  ['personal-info', 'Sharing personal information'],
  ['other', 'Something else'],
];

export default function ReportDialog({ open, onClose, onReport, busy }) {
  const dialog = useRef(null);
  const [reason, setReason] = useState('harassment');
  useEffect(() => {
    if (open && !dialog.current.open) dialog.current.showModal();
    if (!open && dialog.current.open) dialog.current.close();
  }, [open]);
  return (
    <dialog
      className="report-dialog"
      ref={dialog}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      aria-labelledby="report-title"
    >
      <div className="dialog-heading">
        <span className="icon-tile">
          <Flag size={23} />
        </span>
        <button className="icon-button" aria-label="Close report" disabled={busy} onClick={onClose}>
          <X size={20} />
        </button>
      </div>
      <h2 id="report-title">Keep this space kind.</h2>
      <p>
        Why are you reporting this stranger? Your report will end the conversation for both of you.
      </p>
      <fieldset>
        <legend className="sr-only">Report reason</legend>
        {reasons.map(([value, label]) => (
          <label key={value} className="reason-option">
            <input
              type="radio"
              name="reason"
              value={value}
              checked={reason === value}
              onChange={() => setReason(value)}
            />
            <span>{label}</span>
          </label>
        ))}
      </fieldset>
      <p className="dialog-note">
        The reason and anonymous connection IDs are logged. Audio is never attached to a report.
      </p>
      <button
        className="primary-button w-full"
        disabled={busy}
        onClick={async () => {
          if (await onReport(reason)) onClose();
        }}
      >
        {busy ? <LoaderCircle className="spin" size={18} /> : <Flag size={17} />} Report & leave
      </button>
    </dialog>
  );
}
