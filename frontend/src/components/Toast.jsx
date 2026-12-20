import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { IconCheck, IconClose } from './Icons';

const ToastContext = createContext(null);




/**
 * Toast provider: keeps a max of 4 stacked notifications, auto-dismissing
 * each after 3.4s. Exposes show/success/error/info via useToast().
 */
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  /** Removes a single toast by id. */
  const remove = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  /**
   * Queues a new toast and schedules its auto-dismissal.
   * @param {string} message - Text to display.
   * @param {'info'|'success'|'error'} type - Visual variant.
   */
  const show = useCallback(
    (message, type = 'info') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
      setTimeout(() => remove(id), 3400);
    },
    [remove]
  );

  const value = useMemo(
    () => ({
      show,
      success: (msg) => show(msg, 'success'),
      error: (msg) => show(msg, 'error'),
      info: (msg) => show(msg, 'info'),
    }),
    [show]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toast-stack" role="status" aria-live="polite">
        {toasts.map((toast) => (
          <div key={toast.id} className={`toast toast-${toast.type}`}>
            <span className="toast-dot">
              {toast.type === 'success' ? <IconCheck size={14} /> : null}
            </span>
            <span className="toast-text">{toast.message}</span>
            <button
              type="button"
              className="toast-close"
              onClick={() => remove(toast.id)}
              aria-label="Dismiss notification"
            >
              <IconClose size={14} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

/**
 * Show toast notifications from anywhere under <ToastProvider>.
 * @returns {{ show: Function, success: Function, error: Function, info: Function }}
 * @throws {Error} When used outside <ToastProvider>.
 */
export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
}
