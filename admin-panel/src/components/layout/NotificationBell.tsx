import { useCallback, useEffect, useState } from 'react';
import { Bell, BellOff, Bike, CheckCheck, MessageSquare, Megaphone, Package, PackageCheck, Wallet } from 'lucide-react';
import { adminApi } from '../../api/admin';
import { errorMessage } from '../../api/client';
import { asNotification, asOrder, useRealtime } from '../../context/RealtimeContext';
import { useToast } from '../../context/ToastContext';
import { useDebouncedCallback } from '../../hooks/useApi';
import { navigate } from '../../hooks/useHashRoute';
import { useClickOutside } from '../../hooks/usePresence';
import type { AdminNotification } from '../../types';
import { formatRelative, pluralize } from '../../utils/format';
import { IconButton, Spinner } from '../ui/Button';

const CATEGORY_ICONS: Record<string, typeof Bell> = {
  order: Package,
  assignment: Bike,
  delivery: PackageCheck,
  payout: Wallet,
  chat: MessageSquare,
  announcement: Megaphone,
};

const LOCAL_PREFIX = 'local_';

/** Server list wins; locally-created entries (from SSE) stay until the server has them. */
function merge(server: AdminNotification[], current: AdminNotification[]): AdminNotification[] {
  const serverOrderIds = new Set(server.map((n) => n.orderId).filter(Boolean));
  const locals = current.filter((n) => n.id.startsWith(LOCAL_PREFIX) && !serverOrderIds.has(n.orderId));
  return [...locals, ...server];
}

export function NotificationBell() {
  const toast = useToast();
  const [items, setItems] = useState<AdminNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [marking, setMarking] = useState(false);
  const ref = useClickOutside<HTMLDivElement>(open, () => setOpen(false));

  const load = useCallback(async () => {
    try {
      const list = await adminApi.notifications();
      setItems((prev) => merge(list, prev));
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const refreshSoon = useDebouncedCallback(() => void load(), 1200);

  useRealtime(['order.created', 'admin.notification', 'payout.requested'], (payload, event) => {
    if (event === 'admin.notification') {
      const n = asNotification(payload);
      if (!n) return refreshSoon();
      setItems((prev) => [
        n,
        ...prev.filter((p) => p.id !== n.id && !(p.id.startsWith(LOCAL_PREFIX) && n.orderId && p.orderId === n.orderId)),
      ]);
      return;
    }
    if (event === 'order.created') {
      const order = asOrder(payload);
      if (order) {
        const local: AdminNotification = {
          id: `${LOCAL_PREFIX}${order.orderId}`,
          title: 'New order received',
          subtitle: `${order.customerName || 'Customer'} · ${pluralize(order.boxCount, 'box', 'boxes')} → ${order.dropAddress?.label ?? ''}`,
          category: 'order',
          orderId: order.orderId,
          unread: true,
          createdAt: order.createdAt || new Date().toISOString(),
        };
        setItems((prev) => (prev.some((p) => p.orderId === order.orderId) ? prev : [local, ...prev]));
      }
    }
    refreshSoon();
  });

  const unread = items.filter((n) => n.unread).length;

  const markAllRead = async () => {
    setMarking(true);
    try {
      await adminApi.readAllNotifications();
      setItems((prev) => prev.map((n) => ({ ...n, unread: false })));
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setMarking(false);
    }
  };

  return (
    <div className="popover-anchor" ref={ref}>
      <IconButton
        label="Notifications"
        badge={unread}
        className={`bell${unread > 0 ? ' bell--ringing' : ''}`}
        onClick={() => setOpen((o) => !o)}
      >
        <Bell size={20} />
      </IconButton>
      {open && (
        <div className="popover notifications">
          <div className="notifications__header">
            <div>
              <div className="notifications__title">Notifications</div>
              <div className="notifications__sub">{unread > 0 ? `${unread} unread` : 'You are all caught up'}</div>
            </div>
            <button
              type="button"
              className="link-btn"
              onClick={markAllRead}
              disabled={marking || unread === 0}
            >
              {marking ? <Spinner size={12} /> : <CheckCheck size={14} />} Mark all read
            </button>
          </div>
          <div className="notifications__list">
            {loading ? (
              <div className="notifications__empty">
                <Spinner size={20} />
              </div>
            ) : error && items.length === 0 ? (
              <div className="notifications__empty">
                <span>{error}</span>
                <button type="button" className="link-btn" onClick={() => void load()}>
                  Retry
                </button>
              </div>
            ) : items.length === 0 ? (
              <div className="notifications__empty">
                <BellOff size={26} />
                <span>No notifications yet</span>
              </div>
            ) : (
              items.map((n) => {
                const Icon = CATEGORY_ICONS[n.category] ?? Bell;
                return (
                  <button
                    key={n.id}
                    type="button"
                    className={`notification${n.unread ? ' is-unread' : ''}`}
                    onClick={() => {
                      if (n.orderId) navigate('orders', { order: n.orderId });
                      setOpen(false);
                    }}
                  >
                    <span className={`notification__icon notification__icon--${n.category}`}>
                      <Icon size={16} />
                    </span>
                    <span className="notification__body">
                      <span className="notification__title">{n.title}</span>
                      <span className="notification__subtitle">{n.subtitle}</span>
                      <span className="notification__time">{formatRelative(n.createdAt)}</span>
                    </span>
                    {n.unread && <span className="notification__dot" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
