import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { AlertCircle, BellRing, CheckCircle2, Info, X } from 'lucide-react';
import type { Order } from '../types';
import { pluralize } from '../utils/format';

type ToastKind = 'success' | 'error' | 'info' | 'order';

interface ToastItem {
  id: number;
  kind: ToastKind;
  title: string;
  message?: string;
  order?: Order;
  onView?: () => void;
  leaving?: boolean;
}

interface ToastApi {
  success: (title: string, message?: string) => void;
  error: (title: string, message?: string) => void;
  info: (title: string, message?: string) => void;
  order: (order: Order, onView: () => void) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

const DURATION: Record<ToastKind, number> = { success: 3500, info: 4000, error: 6000, order: 30000 };
const MAX_TOASTS = 5;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(1);
  const timers = useRef(new Map<number, number>());

  const remove = useCallback((id: number) => {
    window.clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setToasts((list) => list.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
    window.setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), 260);
  }, []);

  const push = useCallback(
    (toast: Omit<ToastItem, 'id'>) => {
      const id = nextId.current++;
      setToasts((list) => [...list.slice(-(MAX_TOASTS - 1)), { ...toast, id }]);
      timers.current.set(
        id,
        window.setTimeout(() => remove(id), DURATION[toast.kind]),
      );
    },
    [remove],
  );

  const api = useMemo<ToastApi>(
    () => ({
      success: (title, message) => push({ kind: 'success', title, message }),
      error: (title, message) => push({ kind: 'error', title, message }),
      info: (title, message) => push({ kind: 'info', title, message }),
      order: (order, onView) => push({ kind: 'order', title: 'New Order Alert!', order, onView }),
    }),
    [push],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="toaster" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast--${t.kind}${t.leaving ? ' is-leaving' : ''}`} role="status">
            <span className="toast__icon">
              {t.kind === 'success' && <CheckCircle2 size={20} />}
              {t.kind === 'error' && <AlertCircle size={20} />}
              {t.kind === 'info' && <Info size={20} />}
              {t.kind === 'order' && <BellRing size={22} className="toast__bell-ring" />}
            </span>
            <div className="toast__body">
              <div className="toast__title">
                {t.title}
                {t.order && <span className="toast__order-id">{t.order.orderId}</span>}
              </div>
              {t.message && <div className="toast__message">{t.message}</div>}
              {t.order && (
                <div className="toast__order">
                  <div>
                    <strong>{t.order.customerName || 'Customer'}</strong> → {t.order.dropAddress?.label || '—'}
                  </div>
                  <div className="toast__meta">{pluralize(t.order.boxCount, 'box', 'boxes')}</div>
                  <button
                    type="button"
                    className="btn btn--accent btn--sm"
                    onClick={() => {
                      t.onView?.();
                      remove(t.id);
                    }}
                  >
                    View &amp; Assign
                  </button>
                </div>
              )}
            </div>
            <button type="button" className="toast__close" aria-label="Dismiss" onClick={() => remove(t.id)}>
              <X size={16} />
            </button>
            {t.kind === 'order' && <span className="toast__progress" />}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
