import { useEffect } from 'react';
import { IconClose } from './Icons';




/**
 * Accessible modal dialog: closes on Escape or backdrop click and locks
 * body scroll while open.
 * @param {{ open: boolean, onClose?: Function, title?: string, children: any, size?: 'sm'|'lg' }} props
 */
export default function Modal({ open, onClose, title, children, size = 'sm' }) {
  useEffect(() => {
    if (!open) return undefined;
    const handleKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={title || 'Dialog'}
    >
      <div className={`modal-panel modal-${size}`}>
        {title && (
          <header className="modal-header">
            <h3>{title}</h3>
            <button
              type="button"
              className="icon-btn"
              onClick={onClose}
              aria-label="Close dialog"
            >
              <IconClose size={18} />
            </button>
          </header>
        )}
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}
