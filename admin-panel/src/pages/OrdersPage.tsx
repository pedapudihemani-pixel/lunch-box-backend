import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, ChevronRight, ClipboardList, RefreshCw, School, UserPlus, X } from 'lucide-react';
import { adminApi } from '../api/admin';
import { asOrder, useRealtime } from '../context/RealtimeContext';
import { useApi } from '../hooks/useApi';
import { patchParams } from '../hooks/useHashRoute';
import type { AssignSelection, Order, OrderStatus } from '../types';
import { formatDateTime, formatMoney, istDateKey, pluralize } from '../utils/format';
import { ORDER_STATUSES, STATUS_LABELS, isAssignable } from '../utils/status';
import { AssignModal } from '../components/orders/AssignModal';
import { OrderDrawer } from '../components/orders/OrderDrawer';
import { StatusBadge } from '../components/ui/Badges';
import { Button, IconButton } from '../components/ui/Button';
import { EmptyState, ErrorState, TableSkeleton } from '../components/ui/Feedback';
import { SearchInput, Tabs, type TabItem } from '../components/ui/Form';

type Tab = 'all' | OrderStatus;

function matchesSearch(order: Order, search: string): boolean {
  if (!search) return true;
  const q = search.toLowerCase();
  return [
    order.orderId,
    order.customerName,
    order.customerPhone,
    order.recipientName,
    order.dropAddress?.label,
    order.pickupAddress?.area,
    order.partner?.name,
  ].some((v) => (v || '').toLowerCase().includes(q));
}

function sortNewest(list: Order[]): Order[] {
  return [...list].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export function OrdersPage({ params }: { params: Record<string, string> }) {
  const tab: Tab = (ORDER_STATUSES as string[]).includes(params.status) ? (params.status as OrderStatus) : 'all';
  const search = params.search ?? '';
  const date = params.date ?? '';
  const drawerId = params.order ?? null;

  const update = patchParams;

  // Search box: local input, debounced into the URL.
  const [searchInput, setSearchInput] = useState(search);
  useEffect(() => setSearchInput(search), [search]);
  useEffect(() => {
    const value = searchInput.trim();
    if (value === search) return;
    const t = window.setTimeout(() => update({ search: value || undefined }), 400);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);

  const { data, error, loading, reload, setData } = useApi(
    () => adminApi.orders({ status: 'all', search: search || undefined, date: date || undefined }),
    [search, date],
  );

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [assignOpen, setAssignOpen] = useState(false);
  const [assignSelection, setAssignSelection] = useState<AssignSelection | null>(null);
  const [flashIds, setFlashIds] = useState<Set<string>>(new Set());
  const lastDrawerId = useRef<string | null>(drawerId);
  if (drawerId) lastDrawerId.current = drawerId;

  useEffect(() => setSelected(new Set()), [search, date, tab]);

  const flash = (ids: string[]) => {
    setFlashIds((prev) => new Set([...prev, ...ids]));
    window.setTimeout(
      () =>
        setFlashIds((prev) => {
          const next = new Set(prev);
          ids.forEach((id) => next.delete(id));
          return next;
        }),
      1600,
    );
  };

  const matchesFilters = (o: Order) => (!date || istDateKey(o.createdAt) === date) && matchesSearch(o, search);

  const upsert = (orders: Order[], options: { addNew: boolean }) => {
    setData((prev) => {
      if (!prev) return prev;
      const incoming = new Map(orders.map((o) => [o.orderId, o]));
      const next = prev.map((o) => {
        const u = incoming.get(o.orderId);
        if (!u) return o;
        incoming.delete(o.orderId);
        return { ...o, ...u };
      });
      if (options.addNew) incoming.forEach((o) => matchesFilters(o) && next.unshift(o));
      return sortNewest(next);
    });
    flash(orders.map((o) => o.orderId));
  };

  useRealtime(['order.created', 'order.updated'], (payload) => {
    const order = asOrder(payload);
    if (order) upsert([order], { addNew: true });
  });

  const all = data ?? [];
  const counts = useMemo(() => {
    const c: Record<string, number> = { all: all.length };
    ORDER_STATUSES.forEach((s) => (c[s] = 0));
    all.forEach((o) => (c[o.status] = (c[o.status] ?? 0) + 1));
    return c;
  }, [all]);

  const visible = useMemo(() => (tab === 'all' ? all : all.filter((o) => o.status === tab)), [all, tab]);
  const selectable = visible.filter((o) => isAssignable(o.status));
  const selectedOrders = all.filter((o) => selected.has(o.orderId) && isAssignable(o.status));
  const allSelected = selectable.length > 0 && selectable.every((o) => selected.has(o.orderId));

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const toggleAll = () => setSelected(allSelected ? new Set() : new Set(selectable.map((o) => o.orderId)));

  const openAssign = () => {
    setAssignSelection({
      orderIds: selectedOrders.map((o) => o.orderId),
      boxCount: selectedOrders.reduce((sum, o) => sum + (o.boxCount || 0), 0),
      schools: [...new Set(selectedOrders.map((o) => o.dropAddress?.label).filter(Boolean))] as string[],
    });
    setAssignOpen(true);
  };

  const tabs: TabItem<Tab>[] = [
    { key: 'all', label: 'All', count: counts.all },
    ...ORDER_STATUSES.map((s) => ({ key: s, label: STATUS_LABELS[s], count: counts[s] })),
  ];

  const selectedBoxes = selectedOrders.reduce((s, o) => s + (o.boxCount || 0), 0);
  const selectedSchools = new Set(selectedOrders.map((o) => o.dropAddress?.label)).size;

  return (
    <div className="page">
      <div className="card card--flush">
        <div className="toolbar">
          <Tabs items={tabs} value={tab} onChange={(key) => update({ status: key === 'all' ? undefined : key })} />
        </div>
        <div className="toolbar toolbar--filters">
          <SearchInput
            value={searchInput}
            onChange={setSearchInput}
            placeholder="Search order ID, customer, phone, school, partner…"
            className="toolbar__search"
          />
          <div className="date-filter">
            <CalendarDays size={16} />
            <input
              type="date"
              value={date}
              onChange={(e) => update({ date: e.target.value || undefined })}
              aria-label="Filter by date"
            />
            {date && (
              <button type="button" className="date-filter__clear" onClick={() => update({ date: undefined })} aria-label="Clear date">
                <X size={14} />
              </button>
            )}
          </div>
          <Button
            variant={date === istDateKey() ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => update({ date: date === istDateKey() ? undefined : istDateKey() })}
          >
            Today
          </Button>
          <IconButton label="Refresh" onClick={() => void reload()}>
            <RefreshCw size={18} className={loading ? 'spin' : ''} />
          </IconButton>
        </div>

        <div className={`bulk-bar${selectedOrders.length > 0 ? ' is-visible' : ''}`}>
          <div className="bulk-bar__info">
            <strong>{pluralize(selectedOrders.length, 'order')} selected</strong>
            <span>
              {pluralize(selectedBoxes, 'box', 'boxes')} · {pluralize(selectedSchools, 'drop location')}
            </span>
          </div>
          <div className="bulk-bar__actions">
            <Button variant="ghost" size="sm" onClick={() => setSelected(new Set())}>
              Clear
            </Button>
            <Button variant="accent" size="sm" icon={<UserPlus size={15} />} onClick={openAssign}>
              Assign partner
            </Button>
          </div>
        </div>

        {loading && !data ? (
          <TableSkeleton rows={8} cols={7} />
        ) : error ? (
          <ErrorState message={error} onRetry={() => void reload()} />
        ) : visible.length === 0 ? (
          <EmptyState
            icon={<ClipboardList size={26} />}
            title={search || date ? 'No orders match your filters' : tab === 'all' ? 'No orders yet' : `No ${STATUS_LABELS[tab as OrderStatus].toLowerCase()} orders`}
            description={
              search || date
                ? 'Try clearing the search or date filter.'
                : 'New orders from the customer app will appear here instantly.'
            }
            action={
              (search || date) && (
                <Button variant="secondary" size="sm" onClick={() => update({ search: undefined, date: undefined })}>
                  Clear filters
                </Button>
              )
            }
          />
        ) : (
          <div className="table-wrap">
            <table className="table table--hover">
              <thead>
                <tr>
                  <th className="table__check">
                    <input
                      type="checkbox"
                      className="checkbox"
                      checked={allSelected}
                      disabled={selectable.length === 0}
                      onChange={toggleAll}
                      aria-label="Select all assignable orders"
                    />
                  </th>
                  <th>Order</th>
                  <th>Customer</th>
                  <th>Drop / school</th>
                  <th className="num">Boxes</th>
                  <th>Partner</th>
                  <th>Status</th>
                  <th className="num">Fare</th>
                  <th aria-label="Open" />
                </tr>
              </thead>
              <tbody>
                {visible.map((o) => {
                  const canSelect = isAssignable(o.status);
                  return (
                    <tr
                      key={o.orderId}
                      className={`${selected.has(o.orderId) && canSelect ? 'is-selected' : ''}${flashIds.has(o.orderId) ? ' is-flash' : ''}`}
                      onClick={() => update({ order: o.orderId })}
                    >
                      <td className="table__check" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          className="checkbox"
                          checked={canSelect && selected.has(o.orderId)}
                          disabled={!canSelect}
                          onChange={() => toggle(o.orderId)}
                          aria-label={`Select ${o.orderId}`}
                        />
                      </td>
                      <td>
                        <div className="cell-strong mono">{o.orderId}</div>
                        <div className="cell-sub">{formatDateTime(o.createdAt)}</div>
                      </td>
                      <td>
                        <div className="cell-strong">{o.customerName || '—'}</div>
                        <div className="cell-sub">{o.customerPhone}</div>
                      </td>
                      <td>
                        <div className="cell-strong cell-icon">
                          <School size={14} /> {o.dropAddress?.label || '—'}
                        </div>
                        <div className="cell-sub">{o.recipientName}{o.classroomNote ? ` · ${o.classroomNote}` : ''}</div>
                      </td>
                      <td className="num">
                        <span className="box-count">{o.boxCount}</span>
                      </td>
                      <td>
                        {o.partner ? (
                          <>
                            <div className="cell-strong">{o.partner.name}</div>
                            <div className="cell-sub">{o.partner.partnerCode}</div>
                          </>
                        ) : (
                          <span className="muted">Unassigned</span>
                        )}
                      </td>
                      <td>
                        <StatusBadge status={o.status} />
                      </td>
                      <td className="num cell-strong">{formatMoney(o.fare)}</td>
                      <td className="table__chevron">
                        <ChevronRight size={16} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <OrderDrawer
        open={Boolean(drawerId)}
        orderId={drawerId ?? lastDrawerId.current}
        onClose={() => update({ order: undefined })}
        onOrderChange={(o) => upsert([o], { addNew: false })}
      />

      <AssignModal
        open={assignOpen}
        selection={assignSelection}
        onClose={() => setAssignOpen(false)}
        onAssigned={(orders) => {
          upsert(orders, { addNew: false });
          setSelected(new Set());
        }}
      />
    </div>
  );
}
