import { Ban, Bike, CheckCircle2, Package, PackageCheck, Truck, type LucideIcon } from 'lucide-react';
import type { Order } from '../../types';
import { formatDateTime } from '../../utils/format';

interface Step {
  key: string;
  label: string;
  time?: string | null;
  icon: LucideIcon;
  detail?: string;
}

export function OrderTimeline({ order }: { order: Order }) {
  const t = order.timeline ?? {};
  const steps: Step[] = [
    { key: 'placed', label: 'Order placed', time: t.placedAt ?? order.createdAt, icon: Package },
    {
      key: 'assigned',
      label: 'Partner assigned',
      time: t.assignedAt,
      icon: Bike,
      detail: order.partner ? `${order.partner.name} (${order.partner.partnerCode})` : undefined,
    },
    { key: 'accepted', label: 'Accepted · heading to pickup', time: t.acceptedAt, icon: Truck },
    { key: 'picked', label: 'Picked up · in transit', time: t.pickedUpAt, icon: PackageCheck },
    {
      key: 'delivered',
      label: 'Delivered',
      time: t.deliveredAt,
      icon: CheckCircle2,
      detail: order.handedOverTo ? `Handed over to ${order.handedOverTo}` : undefined,
    },
  ];

  const cancelled = order.status === 'cancelled';
  const visible = cancelled ? steps.filter((s) => s.time) : steps;
  if (cancelled) {
    visible.push({
      key: 'cancelled',
      label: 'Cancelled',
      time: t.cancelledAt,
      icon: Ban,
      detail: [order.cancelReason, order.cancelledBy ? `by ${order.cancelledBy}` : null].filter(Boolean).join(' · '),
    });
  }
  const lastDone = visible.reduce((acc, s, i) => (s.time ? i : acc), -1);

  return (
    <ol className="timeline">
      {visible.map((s, i) => {
        const done = Boolean(s.time);
        const current = !cancelled && i === lastDone + 1;
        const Icon = s.icon;
        const cls = [
          'timeline__item',
          done ? 'is-done' : '',
          current ? 'is-current' : '',
          s.key === 'cancelled' ? 'is-cancelled' : '',
        ]
          .filter(Boolean)
          .join(' ');
        return (
          <li key={s.key} className={cls}>
            <span className="timeline__marker">
              <Icon size={14} />
            </span>
            <div className="timeline__content">
              <div className="timeline__label">{s.label}</div>
              <div className="timeline__time">{done ? formatDateTime(s.time) : current ? 'Waiting…' : 'Pending'}</div>
              {s.detail && <div className="timeline__detail">{s.detail}</div>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
