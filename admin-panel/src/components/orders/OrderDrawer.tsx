import { useEffect, useState } from 'react';
import {
  Ban,
  Bike,
  ExternalLink,
  MapPin,
  MessageSquare,
  Navigation,
  Phone,
  RefreshCw,
  Star,
  User,
  UserPlus,
} from 'lucide-react';
import { adminApi } from '../../api/admin';
import { asLocation, asMessage, asOrder, useRealtime } from '../../context/RealtimeContext';
import { useToast } from '../../context/ToastContext';
import { useAction } from '../../hooks/useAction';
import { useApi } from '../../hooks/useApi';
import type { GeoAddress, Order, OrderDetail, PartnerWithStats } from '../../types';
import {
  formatDateTime,
  formatMoney,
  formatRelative,
  formatTime,
  mapsDirectionsUrl,
  mapsEmbedUrl,
  mapsSearchUrl,
  pluralize,
} from '../../utils/format';
import { LIVE_STATUSES, isAssignable, isCancellable } from '../../utils/status';
import { StatusBadge } from '../ui/Badges';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { ErrorState, Skeleton } from '../ui/Feedback';
import { Avatar } from '../ui/Form';
import { Drawer } from '../ui/Overlay';
import { OrderTimeline } from './OrderTimeline';
import { PartnerPicker } from './PartnerPicker';

interface OrderDrawerProps {
  orderId: string | null;
  open: boolean;
  onClose: () => void;
  /** Called whenever this order changes so lists can patch their state. */
  onOrderChange: (order: Order) => void;
}

export function OrderDrawer({ orderId, open, onClose, onOrderChange }: OrderDrawerProps) {
  const { data, error, loading, reload, setData } = useApi<OrderDetail | null>(
    () => (orderId ? adminApi.order(orderId) : Promise.resolve(null)),
    [orderId],
  );
  const order = data;

  const applyOrder = (next: Order) => {
    setData((prev) => (prev ? { ...prev, ...next } : prev));
    onOrderChange(next);
  };

  useRealtime(['order.updated', 'order.message', 'partner.location'], (payload, event) => {
    if (!order) return;
    if (event === 'order.updated') {
      const updated = asOrder(payload);
      if (updated?.orderId === order.orderId) setData((prev) => (prev ? { ...prev, ...updated } : prev));
      return;
    }
    if (event === 'order.message') {
      const msg = asMessage(payload);
      if (msg && msg.orderId === order.orderId) {
        setData((prev) => {
          if (!prev) return prev;
          const existing = prev.messages ?? [];
          if (existing.some((m) => m.id === msg.id)) return prev;
          return { ...prev, messages: [...existing, msg] };
        });
      }
      return;
    }
    const loc = asLocation(payload);
    if (!loc) return;
    const matches = loc.orderId ? loc.orderId === order.orderId : loc.partnerId === order.partnerId;
    if (!matches || !LIVE_STATUSES.includes(order.status)) return;
    setData((prev) =>
      prev
        ? {
            ...prev,
            live: {
              lat: loc.lat,
              lng: loc.lng,
              etaMinutes: loc.etaMinutes ?? prev.live?.etaMinutes ?? null,
              remainingKm: loc.remainingKm ?? prev.live?.remainingKm ?? null,
              updatedAt: loc.updatedAt,
            },
          }
        : prev,
    );
  });

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={
        <span className="drawer-order-title">
          {orderId ?? 'Order'}
          {order && <StatusBadge status={order.status} />}
        </span>
      }
      subtitle={order ? `Placed ${formatDateTime(order.timeline?.placedAt ?? order.createdAt)} · ${order.planType}` : undefined}
      headerExtra={
        <button type="button" className="modal__close" onClick={() => void reload({ silent: true })} aria-label="Refresh">
          <RefreshCw size={16} />
        </button>
      }
    >
      {loading && !order ? (
        <DrawerSkeleton />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void reload()} />
      ) : order ? (
        <OrderDetailBody key={order.orderId} order={order} onChange={applyOrder} />
      ) : null}
    </Drawer>
  );
}

function DrawerSkeleton() {
  return (
    <div className="drawer-skeleton">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="section-card">
          <Skeleton width="35%" height={14} />
          <Skeleton width="80%" />
          <Skeleton width="60%" />
        </div>
      ))}
    </div>
  );
}

function AddressBlock({ title, address, tone }: { title: string; address: GeoAddress; tone: 'pickup' | 'drop' }) {
  return (
    <div className={`address-block address-block--${tone}`}>
      <span className="address-block__pin">
        <MapPin size={16} />
      </span>
      <div className="address-block__body">
        <div className="address-block__title">{title}</div>
        <div className="address-block__label">{address.label}</div>
        <div className="address-block__area">
          {address.area}
          {address.landmark ? ` · ${address.landmark}` : ''}
        </div>
        <a className="map-link" href={mapsSearchUrl(address.lat, address.lng)} target="_blank" rel="noreferrer">
          Open in Google Maps <ExternalLink size={12} />
        </a>
      </div>
    </div>
  );
}

function OrderDetailBody({ order, onChange }: { order: OrderDetail; onChange: (o: Order) => void }) {
  const toast = useToast();
  const assignAction = useAction();
  const [assignOpen, setAssignOpen] = useState(false);
  const [partner, setPartner] = useState<PartnerWithStats | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [flash, setFlash] = useState(false);

  // Highlight the header briefly whenever the status changes live.
  useEffect(() => {
    setFlash(true);
    const t = window.setTimeout(() => setFlash(false), 1200);
    return () => window.clearTimeout(t);
  }, [order.status]);

  const assign = async () => {
    if (!partner) return;
    const result = await assignAction.run(() => adminApi.assignOrders([order.orderId], partner.id), {
      success: `Assigned to ${partner.partnerName}`,
    });
    const updated = result?.assigned.find((o) => o.orderId === order.orderId);
    if (updated) {
      onChange(updated);
      setAssignOpen(false);
      setPartner(null);
    }
  };

  const cancelOrder = async () => {
    const updated = await adminApi.cancelOrder(order.orderId, reason.trim());
    onChange(updated);
    toast.success(`Order ${order.orderId} cancelled`);
  };

  const live = order.live && LIVE_STATUSES.includes(order.status) ? order.live : null;
  const customer = order.customer;

  return (
    <div className={`order-detail${flash ? ' is-flashing' : ''}`}>
      {/* Quick facts */}
      <div className="fact-grid">
        <div className="fact">
          <span>Boxes</span>
          <strong>{order.boxCount}</strong>
        </div>
        <div className="fact">
          <span>Fare</span>
          <strong>{formatMoney(order.fare)}</strong>
        </div>
        <div className="fact">
          <span>Distance</span>
          <strong>{order.distanceKm ? `${order.distanceKm} km` : '—'}</strong>
        </div>
        <div className="fact">
          <span>Time slot</span>
          <strong>{order.timeSlot || '—'}</strong>
        </div>
      </div>

      {live && (
        <section className="section-card section-card--live">
          <div className="section-card__header">
            <h3>
              <span className="live-dot" /> Live tracking
            </h3>
            <span className="muted small">Updated {formatRelative(live.updatedAt) || formatTime(live.updatedAt)}</span>
          </div>
          <div className="live-stats">
            <div>
              <span>ETA</span>
              <strong>{live.etaMinutes != null ? `${live.etaMinutes} min` : '—'}</strong>
            </div>
            <div>
              <span>Remaining</span>
              <strong>{live.remainingKm != null ? `${live.remainingKm} km` : '—'}</strong>
            </div>
            <div>
              <span>Coordinates</span>
              <strong className="mono">
                {live.lat.toFixed(5)}, {live.lng.toFixed(5)}
              </strong>
            </div>
          </div>
          <div className="map-frame">
            <iframe
              title="Partner live location"
              src={mapsEmbedUrl(Number(live.lat.toFixed(4)), Number(live.lng.toFixed(4)))}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
            />
          </div>
          <a className="map-link" href={mapsSearchUrl(live.lat, live.lng)} target="_blank" rel="noreferrer">
            Open partner location in Google Maps <ExternalLink size={12} />
          </a>
        </section>
      )}

      <div className="detail-columns">
        <section className="section-card">
          <div className="section-card__header">
            <h3>
              <User size={16} /> Customer
            </h3>
          </div>
          <div className="person">
            <Avatar name={order.customerName} src={customer?.avatarUrl} size={40} />
            <div>
              <div className="person__name">{order.customerName || 'Unnamed customer'}</div>
              <a className="person__phone" href={`tel:${order.customerPhone}`}>
                <Phone size={12} /> {order.customerPhone}
              </a>
              {customer?.email && <div className="muted small">{customer.email}</div>}
              {customer && <div className="muted small">{pluralize(customer.totalOrders, 'order')} in total</div>}
            </div>
          </div>
          <div className="divider" />
          <div className="kv">
            <span>Recipient</span>
            <strong>{order.recipientName || '—'}</strong>
          </div>
          <div className="kv">
            <span>Recipient phone</span>
            {order.recipientPhone ? <a href={`tel:${order.recipientPhone}`}>{order.recipientPhone}</a> : <strong>—</strong>}
          </div>
          {order.classroomNote && (
            <div className="note-box">
              <strong>Child / class note</strong>
              <span>{order.classroomNote}</span>
            </div>
          )}
        </section>

        <section className="section-card">
          <div className="section-card__header">
            <h3>
              <Navigation size={16} /> Route
            </h3>
            <a
              className="map-link"
              href={mapsDirectionsUrl(order.pickupAddress, order.dropAddress)}
              target="_blank"
              rel="noreferrer"
            >
              Directions <ExternalLink size={12} />
            </a>
          </div>
          <div className="route">
            <AddressBlock title="Pickup" address={order.pickupAddress} tone="pickup" />
            <AddressBlock title={`Drop · ${order.dropTag || 'School'}`} address={order.dropAddress} tone="drop" />
          </div>
          <div className="muted small">
            {order.distanceKm ? `${order.distanceKm} km` : ''}
            {order.estimatedMinutes ? ` · ~${order.estimatedMinutes} min ride` : ''}
          </div>
        </section>
      </div>

      <section className="section-card">
        <div className="section-card__header">
          <h3>Order & payment</h3>
        </div>
        <div className="kv-grid">
          <div className="kv">
            <span>Lunch box type</span>
            <strong>{order.dabbaType}</strong>
          </div>
          <div className="kv">
            <span>Box count</span>
            <strong>{pluralize(order.boxCount, 'box', 'boxes')}</strong>
          </div>
          <div className="kv">
            <span>Weight</span>
            <strong>{order.weightKg ? `${order.weightKg} kg` : '—'}</strong>
          </div>
          <div className="kv">
            <span>Plan</span>
            <strong>{order.planType}</strong>
          </div>
          <div className="kv">
            <span>Payment</span>
            <strong>
              {order.paymentMethod} · at {order.paymentCollectionPoint}
            </strong>
          </div>
          <div className="kv">
            <span>Payment status</span>
            <strong className={order.paymentStatus === 'collected' ? 'text-success' : 'text-warning'}>
              {order.paymentStatus === 'collected' ? 'Collected' : 'Pending'}
            </strong>
          </div>
          <div className="kv">
            <span>Fare</span>
            <strong>{formatMoney(order.fare)}</strong>
          </div>
          <div className="kv">
            <span>Partner earnings</span>
            <strong>{formatMoney(order.partnerEarnings)}</strong>
          </div>
        </div>
      </section>

      <section className="section-card">
        <div className="section-card__header">
          <h3>
            <Bike size={16} /> Delivery partner
          </h3>
          {isAssignable(order.status) && !assignOpen && (
            <Button size="sm" variant="accent" icon={<UserPlus size={14} />} onClick={() => setAssignOpen(true)}>
              {order.partner ? 'Reassign' : 'Assign partner'}
            </Button>
          )}
        </div>
        {order.partner ? (
          <div className="person">
            <Avatar name={order.partner.name} src={order.partner.avatarUrl} size={44} />
            <div>
              <div className="person__name">
                {order.partner.name} <span className="muted">· {order.partner.partnerCode}</span>
              </div>
              <a className="person__phone" href={`tel:${order.partner.phone}`}>
                <Phone size={12} /> {order.partner.phone}
              </a>
              <div className="muted small">
                {order.partner.vehicleType} · {order.partner.vehicleNumber}
                {order.partner.rating ? (
                  <>
                    {' '}
                    · <Star size={11} className="star" /> {order.partner.rating.toFixed(1)}
                  </>
                ) : null}
              </div>
              {order.status === 'assigned' && <div className="pill pill--warning mt-6">Waiting for partner to accept</div>}
            </div>
          </div>
        ) : (
          !assignOpen && <div className="muted">No partner assigned yet.</div>
        )}
        {assignOpen && (
          <div className="inline-assign">
            <PartnerPicker selectedId={partner?.id ?? null} onSelect={setPartner} excludeId={order.partnerId} />
            <div className="section-card__actions">
              <Button variant="ghost" onClick={() => setAssignOpen(false)} disabled={assignAction.busy}>
                Cancel
              </Button>
              <Button variant="accent" onClick={assign} disabled={!partner} loading={assignAction.busy}>
                {partner ? `Assign to ${partner.partnerName}` : 'Select a partner'}
              </Button>
            </div>
          </div>
        )}
      </section>

      <section className="section-card">
        <div className="section-card__header">
          <h3>Status timeline</h3>
        </div>
        <OrderTimeline order={order} />
      </section>

      {order.status === 'delivered' && order.rating != null && (
        <section className="section-card">
          <div className="section-card__header">
            <h3>
              <Star size={16} /> Customer rating
            </h3>
          </div>
          <div className="rating-stars">
            {Array.from({ length: 5 }).map((_, i) => (
              <Star key={i} size={18} className={i < (order.rating ?? 0) ? 'star star--filled' : 'star'} />
            ))}
          </div>
          {order.ratingComment && <p className="muted">“{order.ratingComment}”</p>}
        </section>
      )}

      <section className="section-card">
        <div className="section-card__header">
          <h3>
            <MessageSquare size={16} /> Chat log
          </h3>
          <span className="muted small">{pluralize(order.messages?.length ?? 0, 'message')}</span>
        </div>
        {order.messages && order.messages.length > 0 ? (
          <div className="chat-log">
            {[...order.messages]
              .sort((a, b) => a.sentAtMs - b.sentAtMs)
              .map((m) => (
                <div key={m.id} className={`chat-msg chat-msg--${m.senderRole === 'partner' ? 'partner' : 'customer'}`}>
                  <div className="chat-msg__meta">
                    {m.senderName} · <span className="chat-msg__role">{m.senderRole}</span> · {formatDateTime(m.sentAtMs)}
                  </div>
                  <div className="chat-msg__text">{m.text}</div>
                </div>
              ))}
          </div>
        ) : (
          <div className="muted">No messages between customer and partner.</div>
        )}
      </section>

      {isCancellable(order.status) && (
        <div className="danger-zone">
          <div>
            <strong>Cancel this order</strong>
            <span className="muted small">The customer and assigned partner are notified immediately.</span>
          </div>
          <Button variant="danger" icon={<Ban size={16} />} onClick={() => setCancelOpen(true)}>
            Cancel order
          </Button>
        </div>
      )}

      <ConfirmDialog
        open={cancelOpen}
        variant="danger"
        icon="warning"
        title={`Cancel order ${order.orderId}?`}
        description="This cannot be undone. Please tell the customer why the order is being cancelled."
        confirmLabel="Cancel order"
        cancelLabel="Keep order"
        confirmDisabled={reason.trim().length < 3}
        onConfirm={cancelOrder}
        onClose={() => {
          setCancelOpen(false);
          setReason('');
        }}
      >
        <label className="field">
          <span className="field__label">Reason</span>
          <textarea
            className="textarea"
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. School closed today"
            maxLength={300}
          />
        </label>
      </ConfirmDialog>
    </div>
  );
}
