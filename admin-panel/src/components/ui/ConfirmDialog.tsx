import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, HelpCircle, LogOut, Trash2 } from 'lucide-react';
import { errorMessage } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { useEscape, usePresence } from '../../hooks/usePresence';
import { Button } from './Button';

type Variant = 'danger' | 'warning' | 'primary';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: Variant;
  icon?: 'trash' | 'logout' | 'warning' | 'question';
  /** Extra content (e.g. a reason textarea) rendered under the description. */
  children?: ReactNode;
  confirmDisabled?: boolean;
  /** May return a promise; the dialog shows a loading state and stays open if it throws. */
  onConfirm: () => void | Promise<void>;
  onClose: () => void;
}

const ICONS = {
  trash: Trash2,
  logout: LogOut,
  warning: AlertTriangle,
  question: HelpCircle,
};

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'danger',
  icon,
  children,
  confirmDisabled = false,
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  const toast = useToast();
  const { mounted, visible } = usePresence(open, 200);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) setError(null);
  }, [open]);

  const cancel = () => {
    if (!loading) onClose();
  };
  useEscape(open, cancel);

  if (!mounted) return null;

  const Icon = ICONS[icon ?? (variant === 'danger' ? 'trash' : variant === 'warning' ? 'warning' : 'question')];

  const confirm = async () => {
    if (loading) return;
    setError(null);
    setLoading(true);
    try {
      await onConfirm();
      onClose();
    } catch (err) {
      const message = errorMessage(err);
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  return createPortal(
    <div className={`overlay overlay--center overlay--confirm${visible ? ' is-visible' : ''}`} onMouseDown={cancel}>
      <div
        className={`confirm confirm--${variant}`}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="confirm__icon">
          <Icon size={24} />
        </div>
        <h2 id="confirm-title" className="confirm__title">
          {title}
        </h2>
        {description && <div className="confirm__description">{description}</div>}
        {children && <div className="confirm__extra">{children}</div>}
        {error && <div className="alert alert--error confirm__error">{error}</div>}
        <div className="confirm__actions">
          <Button variant="secondary" onClick={cancel} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button
            variant={variant === 'primary' ? 'primary' : variant === 'warning' ? 'accent' : 'danger'}
            onClick={confirm}
            loading={loading}
            disabled={confirmDisabled}
            autoFocus
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
