// Types mirror API_CONTRACT.md (v2). Keep in sync with the backend contract.

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'assigned'
  | 'arriving_pickup'
  | 'in_transit'
  | 'delivered'
  | 'cancelled';

export interface GeoAddress {
  label: string;
  area: string;
  landmark?: string | null;
  lat: number;
  lng: number;
}

export interface OrderPartner {
  id: string;
  name: string;
  partnerCode: string;
  phone: string;
  rating: number;
  vehicleType: string;
  vehicleNumber: string;
  avatarUrl?: string | null;
}

export interface LiveLocation {
  lat: number;
  lng: number;
  etaMinutes?: number | null;
  remainingKm?: number | null;
  updatedAt?: string | null;
}

export interface OrderTimeline {
  placedAt?: string | null;
  confirmedAt?: string | null;
  assignedAt?: string | null;
  acceptedAt?: string | null;
  pickedUpAt?: string | null;
  deliveredAt?: string | null;
  cancelledAt?: string | null;
}

export type PaymentMethod = 'Cash on Delivery' | 'UPI';

export interface Order {
  orderId: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  partnerId: string | null;
  partner: OrderPartner | null;
  status: OrderStatus;
  pickupAddress: GeoAddress;
  dropAddress: GeoAddress;
  dropTag: string;
  dabbaType: string;
  weightKg: number;
  boxCount: number;
  childId?: string | null;
  recipientName: string;
  recipientPhone: string;
  classroomNote?: string | null;
  timeSlot: string;
  paymentMethod: PaymentMethod | string;
  paymentCollectionPoint: 'Pickup' | 'Drop' | string;
  paymentStatus: 'pending' | 'collected' | string;
  planType: string;
  fare: number;
  partnerEarnings: number;
  distanceKm: number;
  estimatedMinutes: number;
  live: LiveLocation | null;
  handedOverTo: string | null;
  rating: number | null;
  ratingComment: string | null;
  cancelReason: string | null;
  cancelledBy: string | null;
  timeline: OrderTimeline;
  createdAt: string;
  updatedAt: string;
}

export interface Customer {
  id: string;
  userName: string;
  phone: string;
  email: string;
  avatarUrl: string;
  totalOrders: number;
  savedAddressCount: number;
  childrenCount: number;
  hasActiveSubscription?: boolean;
  subscriptionExpired?: boolean;
  subscriptionStartDate?: string | null;
  subscriptionActiveUntil?: string | null;
  subscriptionDaysLeft?: number;
  activeOrderId?: string | null;
  createdAt: string;
}

export interface Address {
  id: string;
  tag: string;
  label: string;
  secondaryInfo?: string | null;
  area: string;
  landmark?: string | null;
  pincode?: string | null;
  lat: number;
  lng: number;
  createdAt: string;
}

export interface Child {
  id: string;
  name: string;
  className: string;
  section?: string | null;
  schoolName: string;
  schoolAddressId?: string | null;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  orderId: string;
  senderRole: string;
  senderId: string;
  senderName: string;
  text: string;
  sentAtMs: number;
}

export interface Partner {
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
  location: { lat: number; lng: number; updatedAt?: string | null } | null;
  createdAt: string;
}

export interface PartnerWithStats extends Partner {
  activeOrderCount: number;
  todayDeliveries: number;
  todayEarnings: number;
}

export interface PartnerInput {
  partnerName: string;
  phone: string;
  email?: string;
  zone: string;
  vehicleType: string;
  vehicleNumber: string;
  upiId?: string;
}

export type PartnerAvailability = 'all' | 'on_duty' | 'off_duty' | 'inactive';

export type PayoutStatus = 'processing' | 'credited' | 'failed';

export interface Payout {
  payoutId: string;
  partnerId: string;
  partnerName: string;
  partnerCode: string;
  amount: number;
  upiId: string;
  status: PayoutStatus;
  referenceId: string | null;
  note: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Zone {
  id: string;
  name: string;
  lat: number;
  lng: number;
  radiusMeters: number;
  createdAt: string;
}

export interface ZoneInput {
  name: string;
  lat: number;
  lng: number;
  radiusMeters: number;
}

export interface Pricing {
  monthlyFarePerBox: number;
  officeMonthlyFarePerBox: number;
  includedKm: number;
  perKmSurcharge: number;
  partnerBasePerOrder: number;
  partnerPerKm: number;
  partnerPerBox: number;
  updatedAt?: string | null;
}

export type NotificationCategory =
  | 'order'
  | 'assignment'
  | 'delivery'
  | 'payout'
  | 'chat'
  | 'announcement';

export interface AdminNotification {
  id: string;
  title: string;
  subtitle: string;
  category: NotificationCategory | string;
  orderId: string | null;
  unread: boolean;
  createdAt: string;
}

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: string;
}

export interface LoginResponse {
  accessToken: string;
  admin: AdminUser;
}

export interface DashboardKpis {
  totalOrders: number;
  todayOrders: number;
  pendingOrders: number;
  activeOrders: number;
  deliveredToday: number;
  totalCustomers: number;
  totalPartners: number;
  onDutyPartners: number;
  revenueToday: number;
  revenueTotal: number;
  pendingPayoutsAmount: number;
}

export interface DayStat {
  date: string;
  day: string;
  orders: number;
  delivered: number;
  revenue: number;
}

export interface SchoolBatch {
  dropLabel: string;
  lat: number;
  lng: number;
  orderCount: number;
  boxCount: number;
  orderIds: string[];
}

export interface DashboardData {
  kpis: DashboardKpis;
  statusCounts: Record<OrderStatus, number>;
  last7Days: DayStat[];
  schoolBatches: SchoolBatch[];
  recentOrders: Order[];
  onDutyPartners: (Partner & { activeOrderCount: number })[];
}

export interface OrderDetail extends Order {
  customer: Customer | null;
  messages: ChatMessage[];
}

export interface CustomerDetail extends Customer {
  addresses: Address[];
  children: Child[];
  orders: Order[];
}

export type BroadcastTarget = 'customers' | 'partners' | 'all';

/** Payload of the `partner.location` SSE event. */
export interface PartnerLocationEvent {
  partnerId: string;
  orderId?: string | null;
  lat: number;
  lng: number;
  etaMinutes?: number | null;
  remainingKm?: number | null;
  updatedAt?: string | null;
}

/** Summary used by the assign modal (from selected orders or a school batch). */
export interface AssignSelection {
  orderIds: string[];
  boxCount: number;
  schools: string[];
}
