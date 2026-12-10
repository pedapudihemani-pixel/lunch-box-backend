import type { OrderStatus } from '../types';

export const ORDER_STATUSES: OrderStatus[] = [
  'pending',
  'confirmed',
  'assigned',
  'arriving_pickup',
  'in_transit',
  'delivered',
  'cancelled',
];

export const STATUS_LABELS: Record<OrderStatus, string> = {
  pending: 'Pending assignment',
  confirmed: 'Confirmed',
  assigned: 'Assigned',
  arriving_pickup: 'Arriving pickup',
  in_transit: 'In transit',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

export const STATUS_SHORT_LABELS: Record<OrderStatus, string> = {
  pending: 'Pending',
  confirmed: 'Confirmed',
  assigned: 'Assigned',
  arriving_pickup: 'Arriving pickup',
  in_transit: 'In transit',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

/** Orders that can still be (re)assigned to a partner. */
export const ASSIGNABLE_STATUSES: OrderStatus[] = ['pending', 'confirmed', 'assigned'];

/** Orders currently out with a partner. */
export const LIVE_STATUSES: OrderStatus[] = ['arriving_pickup', 'in_transit'];

export function isAssignable(status: OrderStatus): boolean {
  return ASSIGNABLE_STATUSES.includes(status);
}

export function isCancellable(status: OrderStatus): boolean {
  return status !== 'delivered' && status !== 'cancelled';
}

export function statusLabel(status: string): string {
  return STATUS_LABELS[status as OrderStatus] ?? status;
}
