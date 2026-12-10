export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'assigned'
  | 'arriving_pickup'
  | 'in_transit'
  | 'delivered'
  | 'cancelled';

export const ACTIVE_STATUSES: OrderStatus[] = [
  'pending',
  'confirmed',
  'assigned',
  'arriving_pickup',
  'in_transit',
];
export const UNASSIGNED_STATUSES: OrderStatus[] = ['pending', 'confirmed'];
export const PARTNER_ACTIVE_STATUSES: OrderStatus[] = ['arriving_pickup', 'in_transit'];
export const PARTNER_OPEN_STATUSES: OrderStatus[] = ['assigned', 'arriving_pickup', 'in_transit'];
export const CUSTOMER_CANCELLABLE: OrderStatus[] = ['pending', 'confirmed', 'assigned'];

export const HANDOVER_OPTIONS = ['School Gate / Watchman', 'Student', 'School Reception'] as const;
export type HandedOverTo = (typeof HANDOVER_OPTIONS)[number];

export const ADDRESS_TAGS = ['Home', 'School', 'Office', 'College', 'Hostel', 'Other'] as const;
export const PAYMENT_METHODS = ['Cash on Delivery', 'UPI', 'Monthly Subscription'] as const;
export const COLLECTION_POINTS = ['Pickup', 'Drop'] as const;

export interface AddressSnapshot {
  label: string;
  area: string;
  landmark: string;
  lat: number;
  lng: number;
}

export interface PartnerSnapshot {
  id: string;
  name: string;
  partnerCode: string;
  phone: string;
  rating: number;
  vehicleType: string;
  vehicleNumber: string;
  avatarUrl: string;
}

export interface LiveLocation {
  lat: number;
  lng: number;
  etaMinutes: number | null;
  remainingKm: number | null;
  updatedAt: string;
}

export interface Order {
  orderId: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  partnerId: string | null;
  partner: PartnerSnapshot | null;
  status: OrderStatus;
  pickupAddress: AddressSnapshot;
  dropAddress: AddressSnapshot;
  dropTag: string;
  dabbaType: string;
  weightKg: number;
  boxCount: number;
  childId: string | null;
  recipientName: string;
  recipientPhone: string;
  classroomNote: string;
  timeSlot: string;
  paymentMethod: string;
  paymentCollectionPoint: string;
  paymentStatus: 'pending' | 'collected';
  planType: string;
  fare: number;
  partnerEarnings: number;
  distanceKm: number;
  estimatedMinutes: number;
  live: LiveLocation | null;
  packing: { verified: boolean; notes: string; verifiedAt: string | null };
  handedOverTo: HandedOverTo | null;
  rating: number | null;
  ratingComment: string | null;
  cancelReason: string | null;
  cancelledBy: 'customer' | 'admin' | null;
  timeline: {
    placedAt: string;
    confirmedAt: string | null;
    assignedAt: string | null;
    acceptedAt: string | null;
    pickedUpAt: string | null;
    deliveredAt: string | null;
    cancelledAt: string | null;
  };
  createdAt: string;
  updatedAt: string;
}

export interface OrderSecrets {
  customerId: string;
  pickupOtp: string;
  dropOtp: string;
}

export interface CustomerDoc {
  id: string;
  userName: string;
  phone: string;
  email: string;
  avatarUrl: string;
  fcmTokens: string[];
  createdAt: string;
  updatedAt: string;
}

export interface PartnerDoc {
  id: string;
  partnerCode: string;
  partnerName: string;
  phone: string;
  email: string;
  avatarUrl: string;
  zone: string;
  vehicleType: string;
  vehicleNumber: string;
  upiId: string;
  rating: number;
  ratingCount: number;
  isOnDuty: boolean;
  isActive: boolean;
  location: { lat: number; lng: number; updatedAt: string } | null;
  fcmTokens: string[];
  createdAt: string;
  updatedAt: string;
}

export interface PayoutDoc {
  payoutId: string;
  partnerId: string;
  partnerName: string;
  partnerCode: string;
  amount: number;
  upiId: string;
  status: 'processing' | 'credited' | 'failed';
  referenceId: string;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface Pricing {
  monthlyFarePerBox: number;
  officeMonthlyFarePerBox: number;
  includedKm: number;
  perKmSurcharge: number;
  partnerBasePerOrder: number;
  partnerPerKm: number;
  partnerPerBox: number;
  updatedAt: string | null;
}
