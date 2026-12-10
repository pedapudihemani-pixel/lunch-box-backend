import { useState } from 'react';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Bike,
  CheckCircle2,
  ClipboardCheck,
  Hourglass,
  IndianRupee,
  Package,
  PackageCheck,
  RefreshCw,
  School,
  Truck,
  UserCheck,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { adminApi } from '../api/admin';
import { useRealtime } from '../context/RealtimeContext';
import { useAuth } from '../context/AuthContext';
import { useApi, useDebouncedCallback } from '../hooks/useApi';
import { navigate } from '../hooks/useHashRoute';
import type { AssignSelection, DashboardData, OrderStatus, SchoolBatch } from '../types';
import { formatDateTime, formatLongToday, formatMoney, formatNumber, istHour, pluralize } from '../utils/format';
import { STATUS_LABELS } from '../utils/status';
import { AssignModal } from '../components/orders/AssignModal';
import { StatusBadge } from '../components/ui/Badges';
import { Button } from '../components/ui/Button';
import { EmptyState, ErrorState, Skeleton, TableSkeleton } from '../components/ui/Feedback';
import { Avatar } from '../components/ui/Form';
import { OrdersRevenueChart } from '../components/ui/OrdersRevenueChart';

interface Trend {
  up: boolean;
  label: string;
}

function trendOf(today: number, yesterday: number, money = false): Trend | null {
  if (today === 0 && yesterday === 0) return null;
  if (yesterday === 0) return { up: true, label: `${money ? formatMoney(today) : `+${formatNumber(today)}`} vs none yesterday` };
  const pct = Math.round(((today - yesterday) / yesterday) * 100);
  return { up: pct >= 0, label: `${pct >= 0 ? '+' : ''}${pct}% vs yesterday` };
}

function KpiCard({
  icon: Icon,
  label,
  value,
  tone,
  trend,
  sub,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  tone: 'navy' | 'orange' | 'green' | 'blue' | 'violet' | 'amber' | 'teal' | 'rose';
  trend?: Trend | null;
  sub?: string;
  onClick?: () => void;
}) {
  return (
    <button type="button" className={`kpi kpi--${tone}${onClick ? ' kpi--clickable' : ''}`} onClick={onClick} disabled={!onClick}>
      <div className="kpi__top">
        <span className="kpi__icon">
          <Icon size={20} />
        </span>
        {trend && (
          <span className={`kpi__trend ${trend.up ? 'is-up' : 'is-down'}`}>
            {trend.up ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
          </span>
        )}
      </div>
      <div className="kpi__value">{value}</div>
      <div className="kpi__label">{label}</div>
      <div className={`kpi__sub${trend ? (trend.up ? ' is-up' : ' is-down') : ''}`}>{trend ? trend.label : sub ?? '\u00a0'}</div>
    </button>
  );
}

const PIPELINE: { status: OrderStatus; icon: LucideIcon }[] = [
  { status: 'pending', icon: Hourglass },
  { status: 'confirmed', icon: ClipboardCheck },
  { status: 'assigned', icon: UserCheck },
  { status: 'arriving_pickup', icon: Bike },
  { status: 'in_transit', icon: Truck },
  { status: 'delivered', icon: PackageCheck },
];

function greeting(): string {
  const h = istHour();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export function DashboardPage() {
  const { admin } = useAuth();
  const { data, error, loading, reload } = useApi(() => adminApi.dashboard(), []);
  const [assignOpen, setAssignOpen] = useState(false);
  const [assignSelection, setAssignSelection] = useState<AssignSelection | null>(null);

  const refresh = useDebouncedCallback(() => void reload({ silent: true }), 700);
  useRealtime(['order.created', 'order.updated', 'partner.updated', 'payout.requested'], refresh);

  const openBatch = (batch: SchoolBatch) => {
    setAssignSelection({ orderIds: batch.orderIds, boxCount: batch.boxCount, schools: [batch.dropLabel] });
    setAssignOpen(true);
  };

  return (
    <div className="page">
      <div className="page-hero">
        <div>
          <h2 className="page-hero__title">
            {greeting()}, {admin?.name?.split(' ')[0] || 'Admin'} 👋
          </h2>
          <p className="page-hero__sub">{formatLongToday()}</p>
        </div>
        <Button variant="secondary" icon={<RefreshCw size={16} className={loading && data ? 'spin' : ''} />} onClick={() => void reload({ silent: Boolean(data) })}>
          Refresh
        </Button>
      </div>

      {error && !data ? (
        <div className="card">
          <ErrorState message={error} onRetry={() => void reload()} />
        </div>
      ) : !data ? (
        <DashboardSkeleton />
      ) : (
        <DashboardContent data={data} onAssignBatch={openBatch} />
      )}

      <AssignModal
        open={assignOpen}
        selection={assignSelection}
        onClose={() => setAssignOpen(false)}
        onAssigned={() => void reload({ silent: true })}
      />
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <>
      <div className="kpi-grid">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="kpi">
            <Skeleton width={40} height={40} radius={12} />
            <Skeleton width="45%" height={26} />
            <Skeleton width="70%" />
          </div>
        ))}
      </div>
      <div className="dash-grid">
        <div className="card dash-grid__wide">
          <Skeleton width="30%" height={18} />
          <Skeleton height={220} radius={12} />
        </div>
        <div className="card">
          <TableSkeleton rows={4} cols={2} />
        </div>
      </div>
    </>
  );
}

function DashboardContent({ data, onAssignBatch }: { data: DashboardData; onAssignBatch: (b: SchoolBatch) => void }) {
  const { kpis, statusCounts, last7Days, schoolBatches, recentOrders, onDutyPartners } = data;
  const today = last7Days[last7Days.length - 1];
  const yesterday = last7Days[last7Days.length - 2];
  const weekOrders = last7Days.reduce((s, d) => s + d.orders, 0);
  const weekRevenue = last7Days.reduce((s, d) => s + d.revenue, 0);

  return (
    <>
      <div className="kpi-grid">
        <KpiCard
          icon={Package}
          tone="navy"
          label="Today's orders"
          value={formatNumber(kpis.todayOrders)}
          trend={today && yesterday ? trendOf(today.orders, yesterday.orders) : null}
          sub={`${formatNumber(kpis.totalOrders)} orders all time`}
          onClick={() => navigate('orders')}
        />
        <KpiCard
          icon={Hourglass}
          tone="amber"
          label="Pending assignment"
          value={formatNumber(kpis.pendingOrders)}
          sub={kpis.pendingOrders > 0 ? 'Waiting for partner' : 'Nothing waiting'}
          onClick={() => navigate('orders', { status: 'pending' })}
        />
        <KpiCard
          icon={Truck}
          tone="blue"
          label="Active deliveries"
          value={formatNumber(kpis.activeOrders)}
          sub="Assigned · pickup · in transit"
          onClick={() => navigate('orders', { status: 'in_transit' })}
        />
        <KpiCard
          icon={CheckCircle2}
          tone="green"
          label="Delivered today"
          value={formatNumber(kpis.deliveredToday)}
          trend={today && yesterday ? trendOf(today.delivered, yesterday.delivered) : null}
          onClick={() => navigate('orders', { status: 'delivered' })}
        />
        <KpiCard
          icon={IndianRupee}
          tone="orange"
          label="Revenue today"
          value={formatMoney(kpis.revenueToday)}
          trend={today && yesterday ? trendOf(today.revenue, yesterday.revenue, true) : null}
          sub={`${formatMoney(kpis.revenueTotal)} all time`}
        />
        <KpiCard
          icon={Bike}
          tone="teal"
          label="Partners on duty"
          value={formatNumber(kpis.onDutyPartners)}
          sub={`of ${pluralize(kpis.totalPartners, 'partner')}`}
          onClick={() => navigate('partners')}
        />
        <KpiCard
          icon={Users}
          tone="violet"
          label="Customers"
          value={formatNumber(kpis.totalCustomers)}
          sub="Registered accounts"
          onClick={() => navigate('customers')}
        />
        <KpiCard
          icon={Wallet}
          tone="rose"
          label="Pending payouts"
          value={formatMoney(kpis.pendingPayoutsAmount)}
          sub={kpis.pendingPayoutsAmount > 0 ? 'Awaiting UPI transfer' : 'All settled'}
          onClick={() => navigate('payouts')}
        />
      </div>

      <div className="dash-grid">
        <section className="card dash-grid__wide">
          <div className="card__header">
            <div>
              <h3 className="card__title">Last 7 days</h3>
              <p className="card__sub">
                {pluralize(weekOrders, 'order')} · {formatMoney(weekRevenue)} revenue
              </p>
            </div>
            <div className="legend">
              <span>
                <span className="legend-dot legend-dot--navy" /> Orders
              </span>
              <span>
                <span className="legend-dot legend-dot--orange" /> Revenue
              </span>
            </div>
          </div>
          {last7Days.length > 0 ? (
            <OrdersRevenueChart data={last7Days} />
          ) : (
            <EmptyState compact title="No activity yet" description="The chart fills in as orders come in." />
          )}
        </section>

        <section className="card">
          <div className="card__header">
            <div>
              <h3 className="card__title">On-duty partners</h3>
              <p className="card__sub">{pluralize(onDutyPartners.length, 'partner')} available right now</p>
            </div>
            <button type="button" className="link-btn" onClick={() => navigate('partners')}>
              View all <ArrowRight size={14} />
            </button>
          </div>
          {onDutyPartners.length === 0 ? (
            <EmptyState compact icon={<Bike size={24} />} title="No one on duty" description="Partners go on duty from the delivery app." />
          ) : (
            <ul className="mini-list">
              {onDutyPartners.map((p) => (
                <li key={p.id} className="mini-list__item">
                  <Avatar name={p.partnerName} src={p.avatarUrl} size={38} />
                  <div className="mini-list__body">
                    <div className="cell-strong">{p.partnerName}</div>
                    <div className="cell-sub">
                      {p.partnerCode} · {p.zone || 'No zone'} · {p.vehicleType}
                    </div>
                  </div>
                  <span className={`load-chip${p.activeOrderCount === 0 ? ' load-chip--free' : ''}`}>
                    {p.activeOrderCount === 0 ? 'Free' : `${p.activeOrderCount} active`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="card">
        <div className="card__header">
          <div>
            <h3 className="card__title">Order pipeline</h3>
            <p className="card__sub">Live count of orders in each stage</p>
          </div>
          {statusCounts.cancelled > 0 && (
            <button type="button" className="pill pill--danger pill--button" onClick={() => navigate('orders', { status: 'cancelled' })}>
              {formatNumber(statusCounts.cancelled)} cancelled
            </button>
          )}
        </div>
        <div className="pipeline">
          {PIPELINE.map(({ status, icon: Icon }, i) => (
            <button key={status} type="button" className={`pipeline__step status-tone--${status}`} onClick={() => navigate('orders', { status })}>
              <span className="pipeline__icon">
                <Icon size={18} />
              </span>
              <span className="pipeline__count">{formatNumber(statusCounts[status] ?? 0)}</span>
              <span className="pipeline__label">{STATUS_LABELS[status]}</span>
              {i < PIPELINE.length - 1 && <ArrowRight size={16} className="pipeline__arrow" />}
            </button>
          ))}
        </div>
      </section>

      <div className="dash-grid">
        <section className="card">
          <div className="card__header">
            <div>
              <h3 className="card__title">School batches awaiting assignment</h3>
              <p className="card__sub">Today's unassigned orders grouped by drop location</p>
            </div>
          </div>
          {schoolBatches.length === 0 ? (
            <EmptyState
              compact
              icon={<School size={24} />}
              title="All caught up"
              description="No unassigned school orders for today."
            />
          ) : (
            <ul className="batch-list">
              {schoolBatches.map((b) => (
                <li key={`${b.dropLabel}-${b.lat}-${b.lng}`} className="batch">
                  <span className="batch__icon">
                    <School size={18} />
                  </span>
                  <div className="batch__body">
                    <div className="cell-strong">{b.dropLabel}</div>
                    <div className="cell-sub">
                      {pluralize(b.orderCount, 'order')} · {pluralize(b.boxCount, 'box', 'boxes')}
                    </div>
                  </div>
                  <Button size="sm" variant="accent" onClick={() => onAssignBatch(b)}>
                    Assign batch
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card card--flush dash-grid__wide">
          <div className="card__header card__header--padded">
            <div>
              <h3 className="card__title">Recent orders</h3>
              <p className="card__sub">Latest bookings across all statuses</p>
            </div>
            <button type="button" className="link-btn" onClick={() => navigate('orders')}>
              All orders <ArrowRight size={14} />
            </button>
          </div>
          {recentOrders.length === 0 ? (
            <EmptyState compact icon={<Package size={24} />} title="No orders yet" description="New orders appear here in real time." />
          ) : (
            <div className="table-wrap">
              <table className="table table--hover">
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Customer</th>
                    <th>Drop</th>
                    <th>Status</th>
                    <th className="num">Fare</th>
                  </tr>
                </thead>
                <tbody>
                  {recentOrders.map((o) => (
                    <tr key={o.orderId} onClick={() => navigate('orders', { order: o.orderId })}>
                      <td>
                        <div className="cell-strong mono">{o.orderId}</div>
                        <div className="cell-sub">{formatDateTime(o.createdAt)}</div>
                      </td>
                      <td>
                        <div className="cell-strong">{o.customerName || '—'}</div>
                        <div className="cell-sub">{pluralize(o.boxCount, 'box', 'boxes')}</div>
                      </td>
                      <td className="cell-ellipsis">{o.dropAddress?.label}</td>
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
    </>
  );
}
