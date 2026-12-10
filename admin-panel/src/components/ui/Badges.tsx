import type { ReactNode } from 'react';
import type { OrderStatus, PayoutStatus } from '../../types';
import { STATUS_LABELS } from '../../utils/status';

export function StatusBadge({ status }: { status: OrderStatus }) {
  return (
    // `key` re-mounts the badge when the status changes so the pop animation replays.
    <span key={status} className={`status-badge status--${status}`}>
      <span className="status-badge__dot" />
      {STATUS_LABELS[status] ?? status}
    </span>
  );
}

const PAYOUT_LABELS: Record<PayoutStatus, string> = {
  processing: 'Processing',
  credited: 'Credited',
  failed: 'Failed',
};

export function PayoutBadge({ status }: { status: PayoutStatus }) {
  return (
    <span className={`status-badge payout--${status}`}>
      <span className="status-badge__dot" />
      {PAYOUT_LABELS[status] ?? status}
    </span>
  );
}

type PillTone = 'neutral' | 'success' | 'danger' | 'warning' | 'accent' | 'navy';

export function Pill({ tone = 'neutral', children }: { tone?: PillTone; children: ReactNode }) {
  return <span className={`pill pill--${tone}`}>{children}</span>;
}
