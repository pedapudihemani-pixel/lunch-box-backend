import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { adminEventsUrl } from '../api/admin';
import type { AdminNotification, Order, Partner, PartnerLocationEvent, Payout } from '../types';

export type RealtimeEvent =
  | 'order.created'
  | 'order.updated'
  | 'order.message'
  | 'partner.location'
  | 'partner.updated'
  | 'payout.requested'
  | 'admin.notification';

const EVENTS: RealtimeEvent[] = [
  'order.created',
  'order.updated',
  'order.message',
  'partner.location',
  'partner.updated',
  'payout.requested',
  'admin.notification',
];

export type ConnectionState = 'connecting' | 'live' | 'offline';

type Handler = (payload: unknown) => void;

interface RealtimeValue {
  state: ConnectionState;
  subscribe: (event: RealtimeEvent, handler: Handler) => () => void;
}

const RealtimeContext = createContext<RealtimeValue | null>(null);

const MAX_BACKOFF_MS = 30000;

export function RealtimeProvider({ token, children }: { token: string | null; children: ReactNode }) {
  const [state, setState] = useState<ConnectionState>('connecting');
  const handlers = useRef(new Map<RealtimeEvent, Set<Handler>>());

  const dispatch = useCallback((event: RealtimeEvent, raw: string) => {
    let payload: unknown = null;
    try {
      payload = raw ? JSON.parse(raw) : null;
    } catch {
      return;
    }
    // Accept both `{...}` and `{ data: {...} }` shapes.
    if (payload && typeof payload === 'object' && 'data' in payload && Object.keys(payload).length <= 3) {
      const inner = (payload as { data: unknown }).data;
      if (inner && typeof inner === 'object') payload = inner;
    }
    handlers.current.get(event)?.forEach((h) => {
      try {
        h(payload);
      } catch (err) {
        console.error(`Realtime handler for ${event} failed`, err);
      }
    });
  }, []);

  useEffect(() => {
    if (!token) return;
    let source: EventSource | null = null;
    let attempts = 0;
    let retryTimer: number | undefined;
    let disposed = false;

    const connect = () => {
      if (disposed) return;
      setState('connecting');
      source = new EventSource(adminEventsUrl(token));
      source.onopen = () => {
        attempts = 0;
        setState('live');
      };
      source.onerror = () => {
        source?.close();
        source = null;
        if (disposed) return;
        setState('offline');
        const delay = Math.min(MAX_BACKOFF_MS, 1000 * 2 ** attempts) + Math.random() * 500;
        attempts += 1;
        retryTimer = window.setTimeout(connect, delay);
      };
      EVENTS.forEach((name) => {
        source?.addEventListener(name, (e) => dispatch(name, (e as MessageEvent<string>).data));
      });
      // Fallback for servers that send unnamed events with a `type` field.
      source.onmessage = (e: MessageEvent<string>) => {
        try {
          const parsed = JSON.parse(e.data) as { type?: string; event?: string; data?: unknown };
          const name = (parsed.event ?? parsed.type) as RealtimeEvent | undefined;
          if (name && EVENTS.includes(name)) dispatch(name, JSON.stringify(parsed.data ?? parsed));
        } catch {
          /* heartbeat or non-JSON message */
        }
      };
    };

    connect();
    return () => {
      disposed = true;
      window.clearTimeout(retryTimer);
      source?.close();
    };
  }, [token, dispatch]);

  const subscribe = useCallback((event: RealtimeEvent, handler: Handler) => {
    let set = handlers.current.get(event);
    if (!set) {
      set = new Set();
      handlers.current.set(event, set);
    }
    set.add(handler);
    return () => {
      set?.delete(handler);
    };
  }, []);

  const value = useMemo(() => ({ state, subscribe }), [state, subscribe]);
  return <RealtimeContext.Provider value={value}>{children}</RealtimeContext.Provider>;
}

export function useRealtimeState(): ConnectionState {
  const ctx = useContext(RealtimeContext);
  return ctx?.state ?? 'offline';
}

/** Subscribes to one or more realtime events for the lifetime of the component. */
export function useRealtime(events: RealtimeEvent | RealtimeEvent[], handler: (payload: unknown, event: RealtimeEvent) => void) {
  const ctx = useContext(RealtimeContext);
  const handlerRef = useRef(handler);
  handlerRef.current = handler;
  const key = Array.isArray(events) ? events.join('|') : events;

  useEffect(() => {
    if (!ctx) return;
    const list = key.split('|') as RealtimeEvent[];
    const unsubs = list.map((name) => ctx.subscribe(name, (payload) => handlerRef.current(payload, name)));
    return () => unsubs.forEach((u) => u());
  }, [ctx, key]);
}

// ---- Payload helpers (tolerant of `{ order: {...} }` style wrappers) ----

function pick<T>(payload: unknown, wrapperKey: string, idKey: string): T | null {
  if (!payload || typeof payload !== 'object') return null;
  const obj = payload as Record<string, unknown>;
  if (idKey in obj) return obj as T;
  const inner = obj[wrapperKey];
  if (inner && typeof inner === 'object' && idKey in (inner as object)) return inner as T;
  return null;
}

export const asOrder = (p: unknown) => pick<Order>(p, 'order', 'orderId');
export const asPartner = (p: unknown) => pick<Partner>(p, 'partner', 'partnerCode');
export const asPayout = (p: unknown) => pick<Payout>(p, 'payout', 'payoutId');
export const asNotification = (p: unknown) => pick<AdminNotification>(p, 'notification', 'title');
export const asMessage = (p: unknown) =>
  pick<{ id: string; orderId: string; senderRole: 'customer' | 'partner'; senderId: string; senderName: string; text: string; sentAtMs: number }>(
    p,
    'message',
    'text',
  );

export function asLocation(p: unknown): PartnerLocationEvent | null {
  if (!p || typeof p !== 'object') return null;
  const obj = p as Record<string, unknown>;
  const loc = (obj.location && typeof obj.location === 'object' ? obj.location : obj) as Record<string, unknown>;
  const partnerId = (obj.partnerId ?? obj.id) as string | undefined;
  if (!partnerId || typeof loc.lat !== 'number' || typeof loc.lng !== 'number') return null;
  return {
    partnerId,
    orderId: (obj.orderId as string | null | undefined) ?? null,
    lat: loc.lat,
    lng: loc.lng,
    etaMinutes: (obj.etaMinutes ?? loc.etaMinutes) as number | null | undefined,
    remainingKm: (obj.remainingKm ?? loc.remainingKm) as number | null | undefined,
    updatedAt: ((obj.updatedAt ?? loc.updatedAt) as string | undefined) ?? new Date().toISOString(),
  };
}
