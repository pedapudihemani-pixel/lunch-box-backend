import { useEffect, useRef, useState } from 'react';
import { adminApi } from '../../api/admin';
import { asOrder, useRealtime } from '../../context/RealtimeContext';
import { useToast } from '../../context/ToastContext';
import { navigate, useHashRoute, type PageKey } from '../../hooks/useHashRoute';
import { installAudioUnlock, playOrderChime } from '../../utils/sound';
import { BroadcastPage } from '../../pages/BroadcastPage';
import { CustomersPage } from '../../pages/CustomersPage';
import { DashboardPage } from '../../pages/DashboardPage';
import { OrdersPage } from '../../pages/OrdersPage';
import { PartnersPage } from '../../pages/PartnersPage';
import { PayoutsPage } from '../../pages/PayoutsPage';
import { SettingsPage } from '../../pages/SettingsPage';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';

const PAGE_META: Record<PageKey, { title: string; subtitle: string }> = {
  dashboard: { title: 'Dashboard', subtitle: "Today's lunch box operations at a glance" },
  orders: { title: 'Orders & Assignment', subtitle: 'Assign delivery partners and track live lunch box trips' },
  partners: { title: 'Delivery Partners', subtitle: 'Manage your delivery fleet and availability' },
  customers: { title: 'Customers', subtitle: 'Parents and professionals using Lunch Box Vizag' },
  payouts: { title: 'Payouts', subtitle: 'Settle partner withdrawal requests' },
  broadcast: { title: 'Broadcast', subtitle: 'Send announcements to customers and partners' },
  settings: { title: 'Settings', subtitle: 'Pricing and demand zones' },
};

const SOUND_KEY = 'lbv_sound_enabled';
const COLLAPSE_KEY = 'lbv_sidebar_collapsed';

export function AppShell() {
  const route = useHashRoute();
  const toast = useToast();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSE_KEY) === '1');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [soundOn, setSoundOn] = useState(() => localStorage.getItem(SOUND_KEY) !== '0');

  useEffect(() => installAudioUnlock(), []);

  useEffect(() => {
    document.title = `${PAGE_META[route.page].title} · Lunch Box Vizag Admin`;
    window.scrollTo({ top: 0 });
  }, [route.page]);

  const toggleCollapse = () => {
    localStorage.setItem(COLLAPSE_KEY, collapsed ? '0' : '1');
    setCollapsed(!collapsed);
  };

  const toggleSound = () => {
    const next = !soundOn;
    localStorage.setItem(SOUND_KEY, next ? '1' : '0');
    setSoundOn(next);
    if (next) playOrderChime();
  };

  const seenOrdersRef = useRef<Set<string> | null>(null);

  const alertNewOrder = (order: ReturnType<typeof asOrder>) => {
    if (!order) return;
    if (!seenOrdersRef.current) seenOrdersRef.current = new Set();
    if (seenOrdersRef.current.has(order.orderId)) return;
    seenOrdersRef.current.add(order.orderId);
    if (soundOn) playOrderChime();
    toast.order(order, () => navigate('orders', { order: order.orderId }));
  };

  useRealtime('order.created', (payload) => {
    alertNewOrder(asOrder(payload));
  });

  // Fallback 5s poller so new orders ALWAYS trigger the alert popup + chime even if SSE reconnects.
  useEffect(() => {
    let active = true;
    const poll = async () => {
      try {
        const list = await adminApi.orders({ status: 'pending' });
        if (!active) return;
        if (seenOrdersRef.current === null) {
          seenOrdersRef.current = new Set(list.map((o) => o.orderId));
          return;
        }
        for (const o of list) {
          if (!seenOrdersRef.current.has(o.orderId)) {
            alertNewOrder(o);
          }
        }
      } catch {
        /* ignore transient network error */
      }
    };
    void poll();
    const id = window.setInterval(() => void poll(), 5000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [soundOn]);

  const meta = PAGE_META[route.page];

  return (
    <div className={`shell${collapsed ? ' shell--collapsed' : ''}`}>
      <Sidebar
        page={route.page}
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        onToggleCollapse={toggleCollapse}
        onCloseMobile={() => setMobileOpen(false)}
      />
      <div className="shell__main">
        <Topbar
          route={route}
          title={meta.title}
          subtitle={meta.subtitle}
          soundOn={soundOn}
          onToggleSound={toggleSound}
          onOpenMenu={() => setMobileOpen(true)}
        />
        <main className="shell__content" key={route.page}>
          {route.page === 'dashboard' && <DashboardPage />}
          {route.page === 'orders' && <OrdersPage params={route.params} />}
          {route.page === 'partners' && <PartnersPage />}
          {route.page === 'customers' && <CustomersPage />}
          {route.page === 'payouts' && <PayoutsPage />}
          {route.page === 'broadcast' && <BroadcastPage />}
          {route.page === 'settings' && <SettingsPage />}
        </main>
      </div>
    </div>
  );
}
