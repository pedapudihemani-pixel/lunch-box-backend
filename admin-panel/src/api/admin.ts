import { API_BASE, request } from './client';
import type {
  AdminNotification,
  AdminUser,
  BroadcastTarget,
  Customer,
  CustomerDetail,
  DashboardData,
  LoginResponse,
  Order,
  OrderDetail,
  OrderStatus,
  Partner,
  PartnerAvailability,
  PartnerInput,
  PartnerWithStats,
  Payout,
  PayoutStatus,
  Pricing,
  Zone,
  ZoneInput,
} from '../types';

const id = (value: string) => encodeURIComponent(value);

export interface OrdersQuery {
  status?: OrderStatus | 'all';
  search?: string;
  date?: string;
}

export const adminApi = {
  // Auth
  login: (email: string, password: string) =>
    request<LoginResponse>('POST', '/admin/auth/login', { email, password }, { auth: false }),
  me: () => request<AdminUser>('GET', '/admin/auth/me'),

  // Dashboard
  dashboard: () => request<DashboardData>('GET', '/admin/dashboard'),

  // Orders
  orders: (query: OrdersQuery = {}) =>
    request<Order[]>('GET', '/admin/orders', undefined, {
      query: { status: query.status ?? 'all', search: query.search, date: query.date },
    }),
  order: (orderId: string) => request<OrderDetail>('GET', `/admin/orders/${id(orderId)}`),
  assignOrders: (orderIds: string[], partnerId: string) =>
    request<{ assigned: Order[] }>('POST', '/admin/orders/assign', { orderIds, partnerId }),
  cancelOrder: (orderId: string, reason: string) =>
    request<Order>('POST', `/admin/orders/${id(orderId)}/cancel`, { reason }),

  // Customers
  customers: (search?: string) =>
    request<Customer[]>('GET', '/admin/customers', undefined, { query: { search } }),
  customer: (customerId: string) => request<CustomerDetail>('GET', `/admin/customers/${id(customerId)}`),
  dispatchToday: (customerId: string) =>
    request<Order>('POST', `/admin/customers/${id(customerId)}/dispatch-today`),

  // Partners
  partners: (query: { search?: string; availability?: PartnerAvailability } = {}) =>
    request<PartnerWithStats[]>('GET', '/admin/partners', undefined, {
      query: { search: query.search, availability: query.availability ?? 'all' },
    }),
  createPartner: (input: PartnerInput) => request<Partner>('POST', '/admin/partners', input),
  updatePartner: (partnerId: string, input: Partial<PartnerInput>) =>
    request<Partner>('PUT', `/admin/partners/${id(partnerId)}`, input),
  setPartnerStatus: (partnerId: string, isActive: boolean) =>
    request<Partner>('PATCH', `/admin/partners/${id(partnerId)}/status`, { isActive }),
  deletePartner: (partnerId: string) => request<unknown>('DELETE', `/admin/partners/${id(partnerId)}`),

  // Payouts
  payouts: (status: PayoutStatus | 'all' = 'all') =>
    request<Payout[]>('GET', '/admin/payouts', undefined, { query: { status } }),
  updatePayout: (
    payoutId: string,
    body: { status: 'credited' | 'failed'; referenceId?: string; note?: string },
  ) => request<Payout>('PATCH', `/admin/payouts/${id(payoutId)}`, body),

  // Zones
  zones: () => request<Zone[]>('GET', '/admin/zones'),
  createZone: (input: ZoneInput) => request<Zone>('POST', '/admin/zones', input),
  updateZone: (zoneId: string, input: Partial<ZoneInput>) =>
    request<Zone>('PUT', `/admin/zones/${id(zoneId)}`, input),
  deleteZone: (zoneId: string) => request<unknown>('DELETE', `/admin/zones/${id(zoneId)}`),

  // Settings
  pricing: () => request<Pricing>('GET', '/admin/settings/pricing'),
  updatePricing: (input: Partial<Pricing>) => request<Pricing>('PUT', '/admin/settings/pricing', input),

  // Notifications
  notifications: () => request<AdminNotification[]>('GET', '/admin/notifications'),
  readAllNotifications: () => request<{ unreadCount: number }>('PATCH', '/admin/notifications/read-all'),
  broadcast: (target: BroadcastTarget, title: string, subtitle: string) =>
    request<{ sentCount: number }>('POST', '/admin/notifications/broadcast', { target, title, subtitle }),
};

export function adminEventsUrl(token: string): string {
  return `${API_BASE}/admin/events?token=${encodeURIComponent(token)}`;
}
