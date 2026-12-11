import { useEffect, type ReactNode } from 'react';

interface Props {
  title: string;
  onClose: () => void;
  /** A narrow window, for a short list. */
  narrow?: boolean;
  children: ReactNode;
}

/** A window over the page. Closes on ✕, Escape, or a click outside it. */
export default function Modal({ title, onClose, narrow = false, children }: Props) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      className="modal-overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`modal-card${narrow ? ' modal-narrow' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="modal-header">
          <h2>{title}</h2>
          <button className="btn-ghost modal-close" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}
