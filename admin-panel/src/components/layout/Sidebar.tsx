import {
  Bike,
  ClipboardList,
  LayoutDashboard,
  Megaphone,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { navigate, type PageKey } from '../../hooks/useHashRoute';
import { useRealtimeState } from '../../context/RealtimeContext';
import { BrandMark } from './BrandMark';

interface NavItem {
  key: PageKey;
  label: string;
  icon: LucideIcon;
}

const NAV_SECTIONS: { title: string; items: NavItem[] }[] = [
  {
    title: 'Operations',
    items: [
      { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { key: 'orders', label: 'Orders & Assignment', icon: ClipboardList },
      { key: 'partners', label: 'Delivery Partners', icon: Bike },
      { key: 'customers', label: 'Customers', icon: Users },
    ],
  },
  {
    title: 'Management',
    items: [
      { key: 'payouts', label: 'Payouts', icon: Wallet },
      { key: 'broadcast', label: 'Broadcast', icon: Megaphone },
      { key: 'settings', label: 'Settings', icon: Settings },
    ],
  },
];

interface SidebarProps {
  page: PageKey;
  collapsed: boolean;
  mobileOpen: boolean;
  onToggleCollapse: () => void;
  onCloseMobile: () => void;
}

export function Sidebar({ page, collapsed, mobileOpen, onToggleCollapse, onCloseMobile }: SidebarProps) {
  const connection = useRealtimeState();
  return (
    <>
      <div className={`sidebar-backdrop${mobileOpen ? ' is-visible' : ''}`} onClick={onCloseMobile} />
      <aside className={`sidebar${collapsed ? ' is-collapsed' : ''}${mobileOpen ? ' is-mobile-open' : ''}`}>
        <div className="sidebar__brand">
          <BrandMark size={40} />
          <div className="sidebar__brand-text">
            <span className="sidebar__brand-name">Lunch Box</span>
            <span className="sidebar__brand-sub">Vizag · Admin</span>
          </div>
        </div>

        <nav className="sidebar__nav">
          {NAV_SECTIONS.map((section) => (
            <div key={section.title} className="sidebar__section">
              <div className="sidebar__section-title">{section.title}</div>
              {section.items.map((item) => {
                const Icon = item.icon;
                const active = item.key === page;
                return (
                  <button
                    key={item.key}
                    type="button"
                    className={`sidebar__link${active ? ' is-active' : ''}`}
                    onClick={() => {
                      navigate(item.key);
                      onCloseMobile();
                    }}
                    title={collapsed ? item.label : undefined}
                  >
                    <Icon size={20} className="sidebar__icon" />
                    <span className="sidebar__label">{item.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="sidebar__footer">
          <div className={`sidebar__live sidebar__live--${connection}`}>
            <span className="live-dot" />
            <span className="sidebar__label">
              {connection === 'live' ? 'Live updates on' : connection === 'connecting' ? 'Connecting…' : 'Reconnecting…'}
            </span>
          </div>
          <button type="button" className="sidebar__collapse" onClick={onToggleCollapse} aria-label="Toggle sidebar">
            {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
            <span className="sidebar__label">Collapse</span>
          </button>
        </div>
      </aside>
    </>
  );
}
