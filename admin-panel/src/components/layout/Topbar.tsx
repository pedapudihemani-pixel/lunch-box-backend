import { useEffect, useState, type FormEvent } from 'react';
import { ChevronDown, LogOut, Menu, Search, Volume2, VolumeX } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { navigate, type Route } from '../../hooks/useHashRoute';
import { useClickOutside } from '../../hooks/usePresence';
import { Avatar } from '../ui/Form';
import { IconButton } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { NotificationBell } from './NotificationBell';

interface TopbarProps {
  route: Route;
  title: string;
  subtitle: string;
  soundOn: boolean;
  onToggleSound: () => void;
  onOpenMenu: () => void;
}

export function Topbar({ route, title, subtitle, soundOn, onToggleSound, onOpenMenu }: TopbarProps) {
  const { admin, logout } = useAuth();
  const [query, setQuery] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const menuRef = useClickOutside<HTMLDivElement>(menuOpen, () => setMenuOpen(false));

  // Mirror the orders page search in the global box.
  useEffect(() => {
    setQuery(route.page === 'orders' ? route.params.search ?? '' : '');
  }, [route.page, route.params.search]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    navigate('orders', { ...(route.page === 'orders' ? route.params : {}), search: query.trim() || undefined, order: undefined });
  };

  return (
    <header className="topbar">
      <div className="topbar__left">
        <IconButton label="Open menu" className="topbar__menu" onClick={onOpenMenu}>
          <Menu size={20} />
        </IconButton>
        <div className="topbar__titles">
          <h1 className="topbar__title">{title}</h1>
          <p className="topbar__subtitle">{subtitle}</p>
        </div>
      </div>

      <form className="topbar__search" onSubmit={submit} role="search">
        <Search size={17} className="topbar__search-icon" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search orders by ID, customer, phone, school…"
          aria-label="Search orders"
        />
        <kbd>Enter</kbd>
      </form>

      <div className="topbar__right">
        <IconButton
          label={soundOn ? 'Mute new-order sound' : 'Unmute & test new-order sound'}
          className={`sound-toggle${soundOn ? ' is-on' : ''}`}
          onClick={onToggleSound}
        >
          {soundOn ? <Volume2 size={20} /> : <VolumeX size={20} />}
        </IconButton>
        <NotificationBell />

        <div className="popover-anchor" ref={menuRef}>
          <button type="button" className="user-chip" onClick={() => setMenuOpen((o) => !o)}>
            <Avatar name={admin?.name || admin?.email || 'Admin'} size={36} tone="orange" />
            <span className="user-chip__text">
              <span className="user-chip__name">{admin?.name || 'Admin'}</span>
              <span className="user-chip__role">{admin?.role || 'admin'}</span>
            </span>
            <ChevronDown size={16} className="user-chip__chevron" />
          </button>
          {menuOpen && (
            <div className="popover user-menu">
              <div className="user-menu__header">
                <Avatar name={admin?.name || admin?.email || 'Admin'} size={42} tone="orange" />
                <div>
                  <div className="user-menu__name">{admin?.name || 'Admin'}</div>
                  <div className="user-menu__email">{admin?.email}</div>
                </div>
              </div>
              <button
                type="button"
                className="user-menu__item user-menu__item--danger"
                onClick={() => {
                  setMenuOpen(false);
                  setConfirmLogout(true);
                }}
              >
                <LogOut size={16} /> Log out
              </button>
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirmLogout}
        variant="primary"
        icon="logout"
        title="Log out of the admin panel?"
        description="You will stop receiving live order alerts on this device until you sign in again."
        confirmLabel="Log out"
        onConfirm={logout}
        onClose={() => setConfirmLogout(false)}
      />
    </header>
  );
}
