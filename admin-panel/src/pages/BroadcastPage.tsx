import { useState, type FormEvent } from 'react';
import { Bell, Bike, CheckCircle2, Globe, Megaphone, Send, Users } from 'lucide-react';
import { adminApi } from '../api/admin';
import { useToast } from '../context/ToastContext';
import type { BroadcastTarget } from '../types';
import { formatTime, pluralize } from '../utils/format';
import { Pill } from '../components/ui/Badges';
import { Button } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { Field } from '../components/ui/Form';

interface SentLog {
  id: number;
  target: BroadcastTarget;
  title: string;
  subtitle: string;
  sentCount: number;
  sentAt: string;
}

const TARGETS: {
  value: BroadcastTarget;
  label: string;
  description: string;
  icon: typeof Users;
}[] = [
  { value: 'all', label: 'Everyone', description: 'All customers & partners', icon: Globe },
  { value: 'customers', label: 'Customers', description: 'Parents & professionals', icon: Users },
  { value: 'partners', label: 'Delivery partners', description: 'Active delivery fleet', icon: Bike },
];

const TARGET_LABEL: Record<BroadcastTarget, string> = {
  all: 'all customers and partners',
  customers: 'all customers',
  partners: 'all delivery partners',
};

export function BroadcastPage() {
  const toast = useToast();
  const [target, setTarget] = useState<BroadcastTarget>('all');
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [errors, setErrors] = useState<{ title?: string; subtitle?: string }>({});
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [lastResult, setLastResult] = useState<{ sentCount: number; target: BroadcastTarget } | null>(null);
  const [history, setHistory] = useState<SentLog[]>([]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const errs: { title?: string; subtitle?: string } = {};
    if (title.trim().length < 2) errs.title = 'Enter a short headline (at least 2 characters).';
    if (subtitle.trim().length < 4) errs.subtitle = 'Enter the announcement message.';
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }
    setErrors({});
    setConfirmOpen(true);
  };

  const sendBroadcast = async () => {
    const cleanTitle = title.trim();
    const cleanSubtitle = subtitle.trim();
    const res = await adminApi.broadcast(target, cleanTitle, cleanSubtitle);
    const count = res?.sentCount ?? 0;
    setLastResult({ sentCount: count, target });
    setHistory((prev) => [
      {
        id: Date.now(),
        target,
        title: cleanTitle,
        subtitle: cleanSubtitle,
        sentCount: count,
        sentAt: new Date().toISOString(),
      },
      ...prev,
    ]);
    setTitle('');
    setSubtitle('');
    toast.success(`Broadcast sent to ${pluralize(count, 'recipient')}`);
  };

  return (
    <div className="page broadcast-grid">
      <section className="card">
        <div className="card__header">
          <div>
            <h3 className="card__title cell-icon">
              <Megaphone size={18} /> Compose announcement
            </h3>
            <p className="card__sub">Delivered as a push notification and saved in the in-app inbox</p>
          </div>
        </div>

        {lastResult && (
          <div className="alert alert--success">
            <CheckCircle2 size={18} />
            <span>
              Sent to <strong>{pluralize(lastResult.sentCount, 'recipient')}</strong> ({TARGET_LABEL[lastResult.target]}).
            </span>
          </div>
        )}

        <form className="stack" onSubmit={handleSubmit} noValidate>
          <div className="field">
            <span className="field__label">
              Audience <span className="field__required">*</span>
            </span>
            <div className="target-grid" role="radiogroup" aria-label="Broadcast audience">
              {TARGETS.map((item) => {
                const Icon = item.icon;
                const active = target === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    className={`target-card${active ? ' is-active' : ''}`}
                    onClick={() => setTarget(item.value)}
                  >
                    <span className="target-card__icon">
                      <Icon size={18} />
                    </span>
                    <span className="target-card__label">{item.label}</span>
                    <span className="target-card__desc">{item.description}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <Field label="Title" required error={errors.title} hint={`${title.length}/120 characters`}>
            <input
              className="input"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (errors.title) setErrors((prev) => ({ ...prev, title: undefined }));
              }}
              placeholder="e.g. Heavy rain alert · slight delays expected"
              maxLength={120}
            />
          </Field>

          <Field label="Message" required error={errors.subtitle} hint={`${subtitle.length}/500 characters`}>
            <textarea
              className="textarea"
              rows={4}
              value={subtitle}
              onChange={(e) => {
                setSubtitle(e.target.value);
                if (errors.subtitle) setErrors((prev) => ({ ...prev, subtitle: undefined }));
              }}
              placeholder="Write a clear, helpful message for parents or delivery partners…"
              maxLength={500}
            />
          </Field>

          <div className="section-card__actions">
            <Button
              variant="ghost"
              disabled={!title && !subtitle}
              onClick={() => {
                setTitle('');
                setSubtitle('');
                setErrors({});
              }}
            >
              Clear
            </Button>
            <Button type="submit" variant="accent" icon={<Send size={16} />}>
              Send broadcast
            </Button>
          </div>
        </form>
      </section>

      <div className="stack">
        <section className="card">
          <div className="card__header">
            <div>
              <h3 className="card__title">Live preview</h3>
              <p className="card__sub">How the alert appears on mobile devices</p>
            </div>
            <Pill tone="navy">{TARGETS.find((t) => t.value === target)?.label}</Pill>
          </div>

          <div className="broadcast-preview">
            <div className="broadcast-preview__icon">
              <Bell size={18} />
            </div>
            <div className="broadcast-preview__body">
              <div className="broadcast-preview__app">
                <span>Lunch Box Vizag</span>
                <span>now</span>
              </div>
              <div className="broadcast-preview__title">{title.trim() || 'Your announcement title'}</div>
              <div className="broadcast-preview__sub">
                {subtitle.trim() || 'Your message will appear here in the notification tray and in-app inbox.'}
              </div>
            </div>
          </div>
        </section>

        {history.length > 0 && (
          <section className="card">
            <div className="card__header">
              <div>
                <h3 className="card__title">Sent this session</h3>
                <p className="card__sub">{pluralize(history.length, 'broadcast')}</p>
              </div>
            </div>
            <ul className="detail-list">
              {history.map((h) => (
                <li key={h.id} className="detail-list__item detail-list__item--stack">
                  <div className="detail-list__row">
                    <div className="cell-strong">{h.title}</div>
                    <Pill tone="success">{pluralize(h.sentCount, 'sent', 'sent')}</Pill>
                  </div>
                  <div className="cell-sub">{h.subtitle}</div>
                  <div className="muted small">
                    To {TARGET_LABEL[h.target]} · {formatTime(h.sentAt)}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <ConfirmDialog
        open={confirmOpen}
        variant="primary"
        icon="question"
        title="Send this broadcast?"
        description={
          <>
            This will send a push notification to <strong>{TARGET_LABEL[target]}</strong> immediately.
          </>
        }
        confirmLabel="Send now"
        onConfirm={sendBroadcast}
        onClose={() => setConfirmOpen(false)}
      >
        <div className="note-box">
          <strong>{title.trim()}</strong>
          <span>{subtitle.trim()}</span>
        </div>
      </ConfirmDialog>
    </div>
  );
}
