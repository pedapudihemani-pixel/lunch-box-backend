import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useEscape, usePresence } from '../../hooks/usePresence';

interface OverlayProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  /** Prevents closing (e.g. while a request is running). */
  locked?: boolean;
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  locked = false,
  size = 'md',
}: OverlayProps & { size?: 'sm' | 'md' | 'lg' }) {
  const { mounted, visible } = usePresence(open);
  const close = () => {
    if (!locked) onClose();
  };
  useEscape(open, close);
  if (!mounted) return null;

  return createPortal(
    <div className={`overlay overlay--center${visible ? ' is-visible' : ''}`} onMouseDown={close}>
      <div
        className={`modal modal--${size}`}
        role="dialog"
        aria-modal="true"
        onMouseDown={(e) => e.stopPropagation()}
      >
        {(title || subtitle) && (
          <header className="modal__header">
            <div>
              {title && <h2 className="modal__title">{title}</h2>}
              {subtitle && <p className="modal__subtitle">{subtitle}</p>}
            </div>
            <button type="button" className="modal__close" onClick={close} aria-label="Close" disabled={locked}>
              <X size={18} />
            </button>
          </header>
        )}
        <div className="modal__body">{children}</div>
        {footer && <footer className="modal__footer">{footer}</footer>}
      </div>
    </div>,
    document.body,
  );
}

export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  locked = false,
  headerExtra,
}: OverlayProps & { headerExtra?: ReactNode }) {
  const { mounted, visible } = usePresence(open, 280);
  const close = () => {
    if (!locked) onClose();
  };
  useEscape(open, close);
  if (!mounted) return null;

  return createPortal(
    <div className={`overlay overlay--drawer${visible ? ' is-visible' : ''}`} onMouseDown={close}>
      <aside className="drawer" role="dialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}>
        <header className="drawer__header">
          <div className="drawer__heading">
            {title && <h2 className="drawer__title">{title}</h2>}
            {subtitle && <div className="drawer__subtitle">{subtitle}</div>}
          </div>
          <div className="drawer__actions">
            {headerExtra}
            <button type="button" className="modal__close" onClick={close} aria-label="Close">
              <X size={18} />
            </button>
          </div>
        </header>
        <div className="drawer__body">{children}</div>
        {footer && <footer className="drawer__footer">{footer}</footer>}
      </aside>
    </div>,
    document.body,
  );
}
