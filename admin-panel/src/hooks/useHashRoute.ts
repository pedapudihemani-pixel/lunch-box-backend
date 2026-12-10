import { useEffect, useState } from 'react';

export type PageKey = 'dashboard' | 'orders' | 'partners' | 'customers' | 'payouts' | 'broadcast' | 'settings';

const PAGES: PageKey[] = ['dashboard', 'orders', 'partners', 'customers', 'payouts', 'broadcast', 'settings'];

export interface Route {
  page: PageKey;
  params: Record<string, string>;
}

function parseHash(): Route {
  const raw = window.location.hash.replace(/^#\/?/, '');
  const [path, qs = ''] = raw.split('?');
  const page = (PAGES as string[]).includes(path) ? (path as PageKey) : 'dashboard';
  const params: Record<string, string> = {};
  new URLSearchParams(qs).forEach((value, key) => {
    params[key] = value;
  });
  return { page, params };
}

function buildHash(page: PageKey, params: Record<string, string | undefined> = {}): string {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v) search.set(k, v);
  });
  const qs = search.toString();
  return `#/${page}${qs ? `?${qs}` : ''}`;
}

export function navigate(
  page: PageKey,
  params: Record<string, string | undefined> = {},
  options: { replace?: boolean } = {},
): void {
  const hash = buildHash(page, params);
  if (hash === window.location.hash) return;
  if (options.replace) {
    window.history.replaceState(null, '', hash);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    window.location.hash = hash;
  }
}

/** Merges `patch` into the current page's params (reads the live URL, so it is never stale). */
export function patchParams(patch: Record<string, string | undefined>): void {
  const { page, params } = parseHash();
  navigate(page, { ...params, ...patch }, { replace: true });
}

export function useHashRoute(): Route {
  const [route, setRoute] = useState<Route>(parseHash);
  useEffect(() => {
    const onChange = () => setRoute(parseHash());
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}
