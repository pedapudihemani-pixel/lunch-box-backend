import { useRef, useState } from 'react';
import {
  Calendar,
  ChevronRight,
  ExternalLink,
  GraduationCap,
  MapPin,
  Package,
  Phone,
  RefreshCw,
  Send,
  Users,
} from 'lucide-react';
import { adminApi } from '../api/admin';
import { useToast } from '../context/ToastContext';
import { useApi, useDebouncedValue } from '../hooks/useApi';
import { navigate } from '../hooks/useHashRoute';
import type { CustomerDetail } from '../types';
import { formatDate, formatDateTime, formatMoney, formatNumber, mapsSearchUrl, pluralize } from '../utils/format';
import { Pill, StatusBadge } from '../components/ui/Badges';
import { Button, IconButton } from '../components/ui/Button';
import { EmptyState, ErrorState, Skeleton, TableSkeleton } from '../components/ui/Feedback';
import { Avatar, SearchInput } from '../components/ui/Form';
import { Drawer } from '../components/ui/Overlay';

export function CustomersPage() {
  const [searchInput, setSearchInput] = useState('');
  const debouncedSearch = useDebouncedValue(searchInput.trim(), 350);
  const [activeId, setActiveId] = useState<string | null>(null);
  const lastId = useRef<string | null>(null);
  if (activeId) lastId.current = activeId;

  const { data, error, loading, reload } = useApi(
    () => adminApi.customers(debouncedSearch || undefined),
    [debouncedSearch],
  );

  const customers = data ?? [];

  return (
    <div className="page">
      <div className="card card--flush">
        <div className="toolbar toolbar--filters">
          <SearchInput
            value={searchInput}
            onChange={setSearchInput}
            placeholder="Search customers by name, phone, email…"
            className="toolbar__search"
          />
          <span className="muted small">{pluralize(customers.length, 'customer')}</span>
          <IconButton label="Refresh" onClick={() => void reload()}>
            <RefreshCw size={18} className={loading ? 'spin' : ''} />
          </IconButton>
        </div>

        {loading && !data ? (
          <TableSkeleton rows={7} cols={6} />
        ) : error ? (
          <ErrorState message={error} onRetry={() => void reload()} />
        ) : customers.length === 0 ? (
          <EmptyState
            icon={<Users size={26} />}
            title={debouncedSearch ? 'No matching customers' : 'No customers yet'}
            description={
              debouncedSearch
                ? 'Try searching with a different name or phone number.'
                : 'Registered accounts from the customer app will appear here.'
            }
            action={
              debouncedSearch ? (
                <Button variant="secondary" size="sm" onClick={() => setSearchInput('')}>
                  Clear search
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="table-wrap">
            <table className="table table--hover">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Phone</th>
                  <th>Monthly Plan (Start – End)</th>
                  <th className="num">Orders</th>
                  <th>Joined</th>
                  <th aria-label="Open" />
                </tr>
              </thead>
              <tbody>
                {customers.map((c) => (
                  <tr key={c.id} onClick={() => setActiveId(c.id)}>
                    <td>
                      <div className="person-cell">
                        <Avatar name={c.userName || c.phone} src={c.avatarUrl} size={36} />
                        <div>
                          <div className="cell-strong">{c.userName || 'Unnamed customer'}</div>
                          <div className="cell-sub">{c.email || 'No email'}</div>
                        </div>
                      </div>
                    </td>
                    <td className="mono">{c.phone}</td>
                    <td>
                      {c.hasActiveSubscription && c.subscriptionActiveUntil ? (
                        <div>
                          <div className="cell-strong">
                            Start: {formatDate(c.subscriptionStartDate)}
                          </div>
                          <div className="cell-sub">
                            End: {formatDate(c.subscriptionActiveUntil)}
                          </div>
                          <div className="cell-sub" style={{ marginTop: 4 }}>
                            <Pill tone={(c.subscriptionDaysLeft ?? 0) <= 3 ? 'warning' : 'success'}>
                              {c.subscriptionDaysLeft ?? 0} {(c.subscriptionDaysLeft ?? 0) === 1 ? 'day' : 'days'} left
                            </Pill>
                          </div>
                        </div>
                      ) : c.subscriptionExpired && c.subscriptionActiveUntil ? (
                        <div>
                          <div className="cell-strong">
                            Ended: {formatDate(c.subscriptionActiveUntil)}
                          </div>
                          <div className="cell-sub" style={{ marginTop: 4 }}>
                            <Pill tone="danger">Expired · Paused</Pill>
                          </div>
                        </div>
                      ) : (
                        <span className="muted small">No active plan</span>
                      )}
                    </td>
                    <td className="num cell-strong">{formatNumber(c.totalOrders)}</td>
                    <td className="muted">{formatDate(c.createdAt)}</td>
                    <td className="table__chevron">
                      <ChevronRight size={16} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <CustomerDrawer
        open={Boolean(activeId)}
        customerId={activeId ?? lastId.current}
        onClose={() => setActiveId(null)}
      />
    </div>
  );
}

function CustomerDrawer({
  open,
  customerId,
  onClose,
}: {
  open: boolean;
  customerId: string | null;
  onClose: () => void;
}) {
  const toast = useToast();
  const [dispatching, setDispatching] = useState(false);
  const { data, error, loading, reload } = useApi<CustomerDetail | null>(
    () => (customerId ? adminApi.customer(customerId) : Promise.resolve(null)),
    [customerId],
  );

  const handleDispatchToday = async () => {
    if (!customerId) return;
    setDispatching(true);
    try {
      const order = await adminApi.dispatchToday(customerId);
      toast.success(`Today's delivery #${order.orderId} scheduled`, 'Assign a delivery partner in Orders');
      await reload({ silent: true });
      onClose();
      navigate('orders', { order: order.orderId });
    } catch (err) {
      toast.error('Could not schedule delivery', (err as Error).message);
    } finally {
      setDispatching(false);
    }
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={data ? data.userName || 'Unnamed customer' : 'Customer profile'}
      subtitle={data ? `${data.phone}${data.email ? ` · ${data.email}` : ''}` : undefined}
      headerExtra={
        <button type="button" className="modal__close" onClick={() => void reload({ silent: true })} aria-label="Refresh">
          <RefreshCw size={16} />
        </button>
      }
    >
      {loading && !data ? (
        <div className="drawer-skeleton">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="section-card">
              <Skeleton width="40%" height={14} />
              <Skeleton width="85%" />
              <Skeleton width="60%" />
            </div>
          ))}
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={() => void reload()} />
      ) : data ? (
        <div className="order-detail">
          <section className="section-card">
            <div className="person">
              <Avatar name={data.userName || data.phone} src={data.avatarUrl} size={48} />
              <div>
                <div className="person__name">{data.userName || 'Unnamed customer'}</div>
                <a className="person__phone" href={`tel:${data.phone}`}>
                  <Phone size={12} /> {data.phone}
                </a>
                <div className="muted small">
                  {data.email || 'No email'} · Joined {formatDate(data.createdAt)}
                </div>
              </div>
            </div>
            <div className="fact-grid mt-6">
              <div className="fact">
                <span>Orders</span>
                <strong>{formatNumber(data.totalOrders)}</strong>
              </div>
              <div className="fact">
                <span>Addresses</span>
                <strong>{formatNumber(data.addresses.length)}</strong>
              </div>
              <div className="fact">
                <span>Children</span>
                <strong>{formatNumber(data.children.length)}</strong>
              </div>
            </div>
          </section>

          <section className="section-card">
            <div className="section-card__header">
              <h3>
                <Calendar size={16} /> Monthly Subscription (₹1800/mo)
              </h3>
              {data.hasActiveSubscription ? (
                <Pill tone={(data.subscriptionDaysLeft ?? 0) <= 3 ? 'warning' : 'success'}>
                  Active · {data.subscriptionDaysLeft ?? 0} {(data.subscriptionDaysLeft ?? 0) === 1 ? 'day' : 'days'} left
                </Pill>
              ) : data.subscriptionExpired ? (
                <Pill tone="danger">Expired · Service Paused</Pill>
              ) : (
                <Pill tone="neutral">Inactive</Pill>
              )}
            </div>
            {data.hasActiveSubscription && data.subscriptionActiveUntil ? (
              <>
                <div className="fact-grid mt-4">
                  <div className="fact">
                    <span>Start Date</span>
                    <strong>{formatDate(data.subscriptionStartDate)}</strong>
                  </div>
                  <div className="fact">
                    <span>End Date</span>
                    <strong>{formatDate(data.subscriptionActiveUntil)}</strong>
                  </div>
                  <div className="fact">
                    <span>Renewal Reminder</span>
                    <strong>3 days before end</strong>
                  </div>
                </div>
                <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {data.activeOrderId ? (
                    <>
                      <button
                        type="button"
                        className="btn btn--sm"
                        style={{
                          background: '#F97316',
                          color: '#FFFFFF',
                          borderColor: '#F97316',
                          fontWeight: 700,
                          justifyContent: 'center',
                          padding: '10px 14px',
                        }}
                        onClick={() => {
                          onClose();
                          navigate('orders', { order: data.activeOrderId! });
                        }}
                      >
                        <ExternalLink size={15} />
                        Assign / Track Active Delivery #{data.activeOrderId}
                      </button>
                      <span className="muted small">
                        Today&apos;s delivery is already created — click above to assign a delivery partner or track live.
                      </span>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="btn btn--sm"
                        disabled={dispatching}
                        style={{
                          background: '#F97316',
                          color: '#FFFFFF',
                          borderColor: '#F97316',
                          fontWeight: 700,
                          justifyContent: 'center',
                          padding: '10px 14px',
                          opacity: dispatching ? 0.7 : 1,
                        }}
                        onClick={() => void handleDispatchToday()}
                      >
                        <Send size={15} />
                        {dispatching ? 'Scheduling...' : "Schedule & Assign Today's Delivery (₹0)"}
                      </button>
                      <span className="muted small">
                        Creates today&apos;s ₹0 monthly plan delivery and opens Orders to assign a partner.
                      </span>
                    </>
                  )}
                </div>
              </>
            ) : data.subscriptionExpired ? (
              <div className="muted small">
                Plan ended on <strong>{formatDate(data.subscriptionActiveUntil)}</strong>. Daily deliveries are paused until the customer renews their ₹1800/month plan.
              </div>
            ) : (
              <div className="muted small">
                Plan activates for 30 days automatically on the customer&apos;s first ₹1800/month order.
              </div>
            )}
          </section>

          <section className="section-card">
            <div className="section-card__header">
              <h3>
                <GraduationCap size={16} /> Children
              </h3>
              <span className="muted small">{pluralize(data.children.length, 'child', 'children')}</span>
            </div>
            {data.children.length === 0 ? (
              <div className="muted">No children added yet.</div>
            ) : (
              <ul className="detail-list">
                {data.children.map((ch) => (
                  <li key={ch.id} className="detail-list__item">
                    <div>
                      <div className="cell-strong">{ch.name}</div>
                      <div className="cell-sub">{ch.schoolName}</div>
                    </div>
                    <Pill tone="navy">
                      Class {ch.className}
                      {ch.section ? ` · Sec ${ch.section}` : ''}
                    </Pill>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="section-card">
            <div className="section-card__header">
              <h3>
                <MapPin size={16} /> Saved addresses
              </h3>
              <span className="muted small">{pluralize(data.addresses.length, 'address', 'addresses')}</span>
            </div>
            {data.addresses.length === 0 ? (
              <div className="muted">No saved addresses yet.</div>
            ) : (
              <ul className="detail-list">
                {data.addresses.map((adr) => (
                  <li key={adr.id} className="detail-list__item detail-list__item--stack">
                    <div className="detail-list__row">
                      <div className="cell-strong">{adr.label}</div>
                      <Pill tone="accent">{adr.tag}</Pill>
                    </div>
                    {adr.secondaryInfo && <div className="cell-sub">{adr.secondaryInfo}</div>}
                    <div className="cell-sub">
                      {adr.area}
                      {adr.landmark ? ` · ${adr.landmark}` : ''}
                      {adr.pincode ? ` · ${adr.pincode}` : ''}
                    </div>
                    <a className="map-link" href={mapsSearchUrl(adr.lat, adr.lng)} target="_blank" rel="noreferrer">
                      View on Google Maps <ExternalLink size={12} />
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="section-card">
            <div className="section-card__header">
              <h3>
                <Package size={16} /> Order history
              </h3>
              <span className="muted small">{pluralize(data.orders.length, 'order')}</span>
            </div>
            {data.orders.length === 0 ? (
              <div className="muted">No orders placed yet.</div>
            ) : (
              <div className="table-wrap">
                <table className="table table--hover">
                  <thead>
                    <tr>
                      <th>Order</th>
                      <th>Drop</th>
                      <th>Status</th>
                      <th className="num">Fare</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.orders.map((o) => (
                      <tr
                        key={o.orderId}
                        onClick={() => {
                          onClose();
                          navigate('orders', { order: o.orderId });
                        }}
                      >
                        <td>
                          <div className="cell-strong mono">{o.orderId}</div>
                          <div className="cell-sub">{formatDateTime(o.createdAt)}</div>
                        </td>
                        <td className="cell-ellipsis">
                          <div className="cell-strong">{o.dropAddress?.label || '—'}</div>
                          <div className="cell-sub">{pluralize(o.boxCount, 'box', 'boxes')}</div>
                        </td>
                        <td>
                          <StatusBadge status={o.status} />
                        </td>
                        <td className="num cell-strong">{formatMoney(o.fare)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      ) : null}
    </Drawer>
  );
}
