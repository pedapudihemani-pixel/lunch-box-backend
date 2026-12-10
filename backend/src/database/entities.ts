import { Column, Entity, Index, PrimaryColumn } from 'typeorm';
import {
  AddressSnapshot,
  HandedOverTo,
  LiveLocation,
  OrderStatus,
  PartnerSnapshot,
} from '../common/types/domain.types';

@Entity('lb_counters')
export class CounterEntity {
  @PrimaryColumn({ type: 'varchar', length: 40 })
  name: string;

  @Column({ type: 'int', default: 0 })
  seq: number;
}

@Entity('lb_otps')
export class OtpEntity {
  @PrimaryColumn({ type: 'varchar', length: 64 })
  key: string;

  @Column({ type: 'varchar', length: 128 })
  codeHash: string;

  @Column({ type: 'int', default: 0 })
  attempts: number;

  @Column({ type: 'bigint' })
  expiresAtMs: number;

  @Column({ type: 'varchar', length: 40 })
  sentAt: string;
}

@Entity('lb_customers')
export class CustomerEntity {
  @PrimaryColumn({ type: 'varchar', length: 48 })
  id: string;

  @Column({ type: 'varchar', length: 120, default: '' })
  userName: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 32 })
  phone: string;

  @Column({ type: 'varchar', length: 160, default: '' })
  email: string;

  @Column({ type: 'text' })
  avatarUrl: string;

  @Column({ type: 'json' })
  fcmTokens: string[];

  @Column({ type: 'varchar', length: 40, nullable: true })
  subscriptionStartDate?: string | null;

  @Column({ type: 'varchar', length: 40, nullable: true })
  subscriptionActiveUntil?: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  lastExpiryReminderDate?: string | null;

  @Column({ type: 'varchar', length: 40 })
  createdAt: string;

  @Column({ type: 'varchar', length: 40 })
  updatedAt: string;
}

@Entity('lb_saved_addresses')
export class SavedAddressEntity {
  @PrimaryColumn({ type: 'varchar', length: 48 })
  id: string;

  @Index()
  @Column({ type: 'varchar', length: 48 })
  customerId: string;

  @Column({ type: 'varchar', length: 32 })
  tag: string;

  @Column({ type: 'varchar', length: 160 })
  label: string;

  @Column({ type: 'varchar', length: 200, default: '' })
  secondaryInfo: string;

  @Column({ type: 'varchar', length: 255 })
  area: string;

  @Column({ type: 'varchar', length: 200, default: '' })
  landmark: string;

  @Column({ type: 'varchar', length: 16, default: '' })
  pincode: string;

  @Column({ type: 'double' })
  lat: number;

  @Column({ type: 'double' })
  lng: number;

  @Column({ type: 'varchar', length: 40 })
  createdAt: string;
}

@Entity('lb_children')
export class ChildEntity {
  @PrimaryColumn({ type: 'varchar', length: 48 })
  id: string;

  @Index()
  @Column({ type: 'varchar', length: 48 })
  customerId: string;

  @Column({ type: 'varchar', length: 120 })
  name: string;

  @Column({ type: 'varchar', length: 32 })
  className: string;

  @Column({ type: 'varchar', length: 16, default: '' })
  section: string;

  @Column({ type: 'varchar', length: 160 })
  schoolName: string;

  @Column({ type: 'varchar', length: 48, nullable: true })
  schoolAddressId: string | null;

  @Column({ type: 'varchar', length: 40 })
  createdAt: string;
}

@Entity('lb_partners')
export class PartnerEntity {
  @PrimaryColumn({ type: 'varchar', length: 48 })
  id: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 32 })
  partnerCode: string;

  @Column({ type: 'varchar', length: 120 })
  partnerName: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 32 })
  phone: string;

  @Column({ type: 'varchar', length: 160, default: '' })
  email: string;

  @Column({ type: 'text' })
  avatarUrl: string;

  @Column({ type: 'varchar', length: 80 })
  zone: string;

  @Column({ type: 'varchar', length: 40 })
  vehicleType: string;

  @Column({ type: 'varchar', length: 32 })
  vehicleNumber: string;

  @Column({ type: 'varchar', length: 120, default: '' })
  upiId: string;

  @Column({ type: 'double', default: 0 })
  rating: number;

  @Column({ type: 'int', default: 0 })
  ratingCount: number;

  @Column({ type: 'boolean', default: false })
  isOnDuty: boolean;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'json', nullable: true })
  location: { lat: number; lng: number; updatedAt: string } | null;

  @Column({ type: 'json' })
  fcmTokens: string[];

  @Column({ type: 'varchar', length: 40 })
  createdAt: string;

  @Column({ type: 'varchar', length: 40 })
  updatedAt: string;
}

@Entity('lb_orders')
export class OrderEntity {
  @PrimaryColumn({ type: 'varchar', length: 32 })
  orderId: string;

  @Index()
  @Column({ type: 'varchar', length: 48 })
  customerId: string;

  @Column({ type: 'varchar', length: 120 })
  customerName: string;

  @Column({ type: 'varchar', length: 32 })
  customerPhone: string;

  @Index()
  @Column({ type: 'varchar', length: 48, nullable: true })
  partnerId: string | null;

  @Column({ type: 'json', nullable: true })
  partner: PartnerSnapshot | null;

  @Index()
  @Column({ type: 'varchar', length: 32 })
  status: OrderStatus;

  @Column({ type: 'json' })
  pickupAddress: AddressSnapshot;

  @Column({ type: 'json' })
  dropAddress: AddressSnapshot;

  @Column({ type: 'varchar', length: 32, default: 'School' })
  dropTag: string;

  @Column({ type: 'varchar', length: 80 })
  dabbaType: string;

  @Column({ type: 'double', default: 1 })
  weightKg: number;

  @Column({ type: 'int', default: 1 })
  boxCount: number;

  @Column({ type: 'varchar', length: 48, nullable: true })
  childId: string | null;

  @Column({ type: 'varchar', length: 120 })
  recipientName: string;

  @Column({ type: 'varchar', length: 32 })
  recipientPhone: string;

  @Column({ type: 'varchar', length: 240, default: '' })
  classroomNote: string;

  @Column({ type: 'varchar', length: 64, default: 'Ready Now' })
  timeSlot: string;

  @Column({ type: 'varchar', length: 48 })
  paymentMethod: string;

  @Column({ type: 'varchar', length: 32 })
  paymentCollectionPoint: string;

  @Column({ type: 'varchar', length: 24, default: 'pending' })
  paymentStatus: 'pending' | 'collected';

  @Column({ type: 'varchar', length: 64 })
  planType: string;

  @Column({ type: 'int' })
  fare: number;

  @Column({ type: 'int' })
  partnerEarnings: number;

  @Column({ type: 'double' })
  distanceKm: number;

  @Column({ type: 'int' })
  estimatedMinutes: number;

  @Column({ type: 'json', nullable: true })
  live: LiveLocation | null;

  @Column({ type: 'json' })
  packing: { verified: boolean; notes: string; verifiedAt: string | null };

  @Column({ type: 'varchar', length: 64, nullable: true })
  handedOverTo: HandedOverTo | null;

  @Column({ type: 'int', nullable: true })
  rating: number | null;

  @Column({ type: 'text', nullable: true })
  ratingComment: string | null;

  @Column({ type: 'text', nullable: true })
  cancelReason: string | null;

  @Column({ type: 'varchar', length: 16, nullable: true })
  cancelledBy: 'customer' | 'admin' | null;

  @Column({ type: 'json' })
  timeline: {
    placedAt: string;
    confirmedAt: string | null;
    assignedAt: string | null;
    acceptedAt: string | null;
    pickedUpAt: string | null;
    deliveredAt: string | null;
    cancelledAt: string | null;
  };

  @Index()
  @Column({ type: 'varchar', length: 40 })
  createdAt: string;

  @Column({ type: 'varchar', length: 40 })
  updatedAt: string;
}

@Entity('lb_order_secrets')
export class OrderSecretEntity {
  @PrimaryColumn({ type: 'varchar', length: 32 })
  orderId: string;

  @Column({ type: 'varchar', length: 48 })
  customerId: string;

  @Column({ type: 'varchar', length: 10 })
  pickupOtp: string;

  @Column({ type: 'varchar', length: 10 })
  dropOtp: string;
}

@Entity('lb_order_messages')
export class OrderMessageEntity {
  @PrimaryColumn({ type: 'varchar', length: 48 })
  id: string;

  @Index()
  @Column({ type: 'varchar', length: 32 })
  orderId: string;

  @Column({ type: 'varchar', length: 16 })
  senderRole: 'customer' | 'partner';

  @Column({ type: 'varchar', length: 48 })
  senderId: string;

  @Column({ type: 'varchar', length: 120 })
  senderName: string;

  @Column({ type: 'text' })
  text: string;

  @Column({ type: 'bigint' })
  sentAtMs: number;

  @Column({ type: 'boolean', default: false })
  readByCustomer: boolean;

  @Column({ type: 'boolean', default: false })
  readByPartner: boolean;
}

@Entity('lb_notifications')
export class NotificationEntity {
  @PrimaryColumn({ type: 'varchar', length: 48 })
  id: string;

  @Column({ type: 'varchar', length: 16 })
  userRole: 'customer' | 'partner';

  @Index()
  @Column({ type: 'varchar', length: 48 })
  userId: string;

  @Column({ type: 'varchar', length: 160 })
  title: string;

  @Column({ type: 'text' })
  subtitle: string;

  @Column({ type: 'varchar', length: 32 })
  category: string;

  @Column({ type: 'varchar', length: 32, nullable: true })
  orderId: string | null;

  @Column({ type: 'boolean', default: true })
  unread: boolean;

  @Index()
  @Column({ type: 'varchar', length: 40 })
  createdAt: string;
}

@Entity('lb_admin_notifications')
export class AdminNotificationEntity {
  @PrimaryColumn({ type: 'varchar', length: 48 })
  id: string;

  @Column({ type: 'varchar', length: 160 })
  title: string;

  @Column({ type: 'text' })
  subtitle: string;

  @Column({ type: 'varchar', length: 32 })
  category: string;

  @Column({ type: 'varchar', length: 32, nullable: true })
  orderId: string | null;

  @Column({ type: 'boolean', default: true })
  unread: boolean;

  @Index()
  @Column({ type: 'varchar', length: 40 })
  createdAt: string;
}

@Entity('lb_payouts')
export class PayoutEntity {
  @PrimaryColumn({ type: 'varchar', length: 48 })
  payoutId: string;

  @Index()
  @Column({ type: 'varchar', length: 48 })
  partnerId: string;

  @Column({ type: 'varchar', length: 120 })
  partnerName: string;

  @Column({ type: 'varchar', length: 32 })
  partnerCode: string;

  @Column({ type: 'int' })
  amount: number;

  @Column({ type: 'varchar', length: 120 })
  upiId: string;

  @Index()
  @Column({ type: 'varchar', length: 24 })
  status: 'processing' | 'credited' | 'failed';

  @Column({ type: 'varchar', length: 120, default: '' })
  referenceId: string;

  @Column({ type: 'text' })
  note: string;

  @Index()
  @Column({ type: 'varchar', length: 40 })
  createdAt: string;

  @Column({ type: 'varchar', length: 40 })
  updatedAt: string;
}

@Entity('lb_zones')
export class ZoneEntity {
  @PrimaryColumn({ type: 'varchar', length: 48 })
  id: string;

  @Column({ type: 'varchar', length: 80 })
  name: string;

  @Column({ type: 'double' })
  lat: number;

  @Column({ type: 'double' })
  lng: number;

  @Column({ type: 'int' })
  radiusMeters: number;

  @Column({ type: 'varchar', length: 40 })
  createdAt: string;
}

@Entity('lb_settings')
export class SettingEntity {
  @PrimaryColumn({ type: 'varchar', length: 48 })
  key: string;

  @Column({ type: 'json' })
  value: Record<string, unknown>;

  @Column({ type: 'varchar', length: 40 })
  updatedAt: string;
}

export const ALL_ENTITIES = [
  CounterEntity,
  OtpEntity,
  CustomerEntity,
  SavedAddressEntity,
  ChildEntity,
  PartnerEntity,
  OrderEntity,
  OrderSecretEntity,
  OrderMessageEntity,
  NotificationEntity,
  AdminNotificationEntity,
  PayoutEntity,
  ZoneEntity,
  SettingEntity,
];
