import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { randomInt } from 'crypto';
import {
  ChildEntity,
  CustomerEntity,
  OrderEntity,
  PartnerEntity,
  SavedAddressEntity,
} from '../database/entities';
import { FirebaseService } from '../firebase/firebase.module';
import { TokenService } from '../auth/token.service';
import { OtpService } from '../auth/otp.service';
import { NotificationsService } from '../notifications/notifications.module';
import { StorageService } from '../storage/storage.module';
import { PricingService } from '../pricing/pricing.module';
import { MapsService } from '../maps/maps.module';
import { invalidState, OrdersRepository } from '../orders/orders.repository';
import { AppException } from '../common/exceptions/app.exception';
import { normalizeIndianPhone } from '../common/helpers/phone.helper';
import { nowIso } from '../common/helpers/date.helper';
import {
  ACTIVE_STATUSES,
  CUSTOMER_CANCELLABLE,
  Order,
} from '../common/types/domain.types';
import {
  AddressDto,
  ChildDto,
  CreateOrderDto,
  EstimateDto,
  UpdateAddressDto,
  UpdateChildDto,
  UpdateCustomerProfileDto,
} from './dto/customer.dto';

const otp4 = () => String(randomInt(1000, 10000));

@Injectable()
export class CustomerService implements OnModuleInit, OnModuleDestroy {
  private reminderTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(CustomerEntity)
    private readonly customers: Repository<CustomerEntity>,
    @InjectRepository(SavedAddressEntity)
    private readonly addresses: Repository<SavedAddressEntity>,
    @InjectRepository(ChildEntity)
    private readonly children: Repository<ChildEntity>,
    @InjectRepository(OrderEntity)
    private readonly orderEntities: Repository<OrderEntity>,
    private readonly firebase: FirebaseService,
    private readonly tokens: TokenService,
    private readonly otp: OtpService,
    private readonly notifications: NotificationsService,
    private readonly storage: StorageService,
    private readonly pricing: PricingService,
    private readonly maps: MapsService,
    private readonly orders: OrdersRepository,
  ) {}

  onModuleInit() {
    this.checkAllSubscriptionReminders().catch(() => undefined);
    this.reminderTimer = setInterval(() => {
      this.checkAllSubscriptionReminders().catch(() => undefined);
    }, 60 * 60 * 1000);
  }

  onModuleDestroy() {
    if (this.reminderTimer) {
      clearInterval(this.reminderTimer);
      this.reminderTimer = null;
    }
  }

  private async getCustomer(customerId: string): Promise<CustomerEntity> {
    const row = await this.customers.findOne({ where: { id: customerId } });
    if (!row) throw AppException.notFound('Customer account not found', 'CUSTOMER_NOT_FOUND');
    return row;
  }

  private hasActiveSubscription(c: CustomerEntity): boolean {
    if (!c.subscriptionActiveUntil) return false;
    return Date.parse(c.subscriptionActiveUntil) > Date.now();
  }

  private subscriptionDaysLeft(c: CustomerEntity): number {
    if (!c.subscriptionActiveUntil) return 0;
    const msLeft = Date.parse(c.subscriptionActiveUntil) - Date.now();
    if (msLeft <= 0) return 0;
    return Math.ceil(msLeft / (24 * 60 * 60 * 1000));
  }

  private formatShortDate(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }

  private async checkSubscriptionReminder(c: CustomerEntity): Promise<void> {
    if (!c.subscriptionActiveUntil) return;
    const endMs = Date.parse(c.subscriptionActiveUntil);
    if (Number.isNaN(endMs)) return;
    const msLeft = endMs - Date.now();
    const todayKey = new Date().toISOString().slice(0, 10);
    const endLabel = this.formatShortDate(c.subscriptionActiveUntil);

    if (msLeft <= 0) {
      if (c.lastExpiryReminderDate === `expired:${c.subscriptionActiveUntil}`) return;
      await this.customers.update(
        { id: c.id },
        { lastExpiryReminderDate: `expired:${c.subscriptionActiveUntil}` },
      );
      c.lastExpiryReminderDate = `expired:${c.subscriptionActiveUntil}`;
      await this.notifications.notifyUser('customer', c.id, {
        title: 'Monthly Plan Expired · Service Paused',
        subtitle: `Your ₹1800/month Lunch Box plan ended on ${endLabel}. Pay ₹1800/month to resume daily lunch deliveries.`,
        category: 'announcement',
      });
      return;
    }

    const daysLeft = Math.ceil(msLeft / (24 * 60 * 60 * 1000));
    if (daysLeft > 3) return;

    if (c.lastExpiryReminderDate === todayKey) return;

    const title =
      daysLeft === 0
        ? 'Monthly Plan Expires Today'
        : `Monthly Plan Expiring in ${daysLeft} Day${daysLeft === 1 ? '' : 's'}`;
    const subtitle = `Your ₹1800/month Lunch Box plan (valid till ${endLabel}) is ending soon. Renew to continue uninterrupted daily deliveries.`;

    await this.customers.update({ id: c.id }, { lastExpiryReminderDate: todayKey });
    c.lastExpiryReminderDate = todayKey;
    await this.notifications.notifyUser('customer', c.id, {
      title,
      subtitle,
      category: 'announcement',
    });
  }

  private async checkAllSubscriptionReminders(): Promise<void> {
    const all = await this.customers.find();
    for (const c of all) {
      if (c.subscriptionActiveUntil) {
        await this.checkSubscriptionReminder(c);
      }
    }
  }

  async profileView(c: CustomerEntity) {
    await this.checkSubscriptionReminder(c);
    const [totalOrders, savedAddressCount, childrenCount] = await Promise.all([
      this.orderEntities.count({ where: { customerId: c.id } }),
      this.addresses.count({ where: { customerId: c.id } }),
      this.children.count({ where: { customerId: c.id } }),
    ]);
    const active = this.hasActiveSubscription(c);
    const startDate =
      c.subscriptionStartDate ??
      (c.subscriptionActiveUntil
        ? new Date(Date.parse(c.subscriptionActiveUntil) - 30 * 24 * 60 * 60 * 1000).toISOString()
        : null);
    return {
      id: c.id,
      userName: c.userName,
      phone: c.phone,
      email: c.email,
      avatarUrl: c.avatarUrl,
      totalOrders,
      savedAddressCount,
      childrenCount,
      hasActiveSubscription: active,
      subscriptionExpired: Boolean(c.subscriptionActiveUntil && !active),
      subscriptionStartDate: startDate,
      subscriptionActiveUntil: c.subscriptionActiveUntil ?? null,
      subscriptionDaysLeft: active ? this.subscriptionDaysLeft(c) : 0,
      createdAt: c.createdAt,
    };
  }

  // ───────────────────────── Auth ─────────────────────────

  sendOtp(phone: string) {
    return this.otp.send('customer', normalizeIndianPhone(phone));
  }

  async verifyOtp(rawPhone: string, code: string, fcmToken?: string) {
    const phone = normalizeIndianPhone(rawPhone);
    await this.otp.verify('customer', phone, code);

    let customer = await this.customers.findOne({ where: { phone } });
    if (!customer) {
      const now = nowIso();
      customer = await this.customers.save({
        id: this.firebase.newId('cus'),
        userName: '',
        phone,
        email: '',
        avatarUrl: '',
        fcmTokens: [],
        subscriptionActiveUntil: null,
        createdAt: now,
        updatedAt: now,
      });
    }
    if (fcmToken) await this.notifications.registerToken('customer', customer.id, fcmToken);

    return {
      ...this.tokens.issuePair(customer.id, 'customer'),
      firebaseToken: await this.tokens.firebaseToken(customer.id, 'customer'),
      isNewUser: !customer.userName,
      customer: await this.profileView(customer),
    };
  }

  async refresh(refreshToken: string) {
    const id = this.tokens.verifyRefresh(refreshToken, 'customer');
    await this.getCustomer(id);
    return this.tokens.issuePair(id, 'customer');
  }

  async firebaseToken(customerId: string) {
    await this.getCustomer(customerId);
    return { firebaseToken: await this.tokens.firebaseToken(customerId, 'customer') };
  }

  logout(customerId: string, fcmToken?: string) {
    return this.notifications.removeToken('customer', customerId, fcmToken);
  }

  // ───────────────────────── Profile ─────────────────────────

  async getProfile(customerId: string) {
    return this.profileView(await this.getCustomer(customerId));
  }

  async updateProfile(customerId: string, dto: UpdateCustomerProfileDto) {
    await this.getCustomer(customerId);
    await this.customers.update({ id: customerId }, { ...dto, updatedAt: nowIso() });
    return this.getProfile(customerId);
  }

  async uploadAvatar(customerId: string, file: Express.Multer.File | undefined) {
    await this.getCustomer(customerId);
    const avatarUrl = await this.storage.uploadAvatar('customers', customerId, file);
    await this.customers.update({ id: customerId }, { avatarUrl, updatedAt: nowIso() });
    return { avatarUrl };
  }

  // ───────────────────────── Addresses ─────────────────────────

  async listAddresses(customerId: string) {
    const rows = await this.addresses.find({
      where: { customerId },
      order: { createdAt: 'ASC' },
    });
    return rows.map(({ customerId: _cid, ...rest }) => rest);
  }

  async addAddress(customerId: string, dto: AddressDto) {
    await this.getCustomer(customerId);
    const address: SavedAddressEntity = {
      id: this.firebase.newId('adr'),
      customerId,
      tag: dto.tag,
      label: dto.label,
      secondaryInfo: dto.secondaryInfo ?? '',
      area: dto.area,
      landmark: dto.landmark ?? '',
      pincode: dto.pincode ?? '',
      lat: dto.lat,
      lng: dto.lng,
      createdAt: nowIso(),
    };
    await this.addresses.save(address);
    const { customerId: _cid, ...rest } = address;
    return rest;
  }

  async updateAddress(customerId: string, addressId: string, dto: UpdateAddressDto) {
    const existing = await this.addresses.findOne({ where: { id: addressId, customerId } });
    if (!existing) throw AppException.notFound('Address not found', 'ADDRESS_NOT_FOUND');
    const updated = await this.addresses.save({ ...existing, ...dto });
    const { customerId: _cid, ...rest } = updated;
    return rest;
  }

  async deleteAddress(customerId: string, addressId: string) {
    const res = await this.addresses.delete({ id: addressId, customerId });
    if (!res.affected) throw AppException.notFound('Address not found', 'ADDRESS_NOT_FOUND');
  }

  // ───────────────────────── Children ─────────────────────────

  async listChildren(customerId: string) {
    const rows = await this.children.find({
      where: { customerId },
      order: { createdAt: 'ASC' },
    });
    return rows.map(({ customerId: _cid, ...rest }) => rest);
  }

  private async assertSchoolAddress(customerId: string, addressId?: string) {
    if (!addressId) return;
    const found = await this.addresses.findOne({ where: { id: addressId, customerId } });
    if (!found) throw AppException.notFound('Linked school address not found', 'ADDRESS_NOT_FOUND');
  }

  async addChild(customerId: string, dto: ChildDto) {
    await this.getCustomer(customerId);
    await this.assertSchoolAddress(customerId, dto.schoolAddressId);
    const child: ChildEntity = {
      id: this.firebase.newId('chd'),
      customerId,
      name: dto.name,
      className: dto.className,
      section: dto.section ?? '',
      schoolName: dto.schoolName,
      schoolAddressId: dto.schoolAddressId ?? null,
      createdAt: nowIso(),
    };
    await this.children.save(child);
    const { customerId: _cid, ...rest } = child;
    return rest;
  }

  async updateChild(customerId: string, childId: string, dto: UpdateChildDto) {
    const existing = await this.children.findOne({ where: { id: childId, customerId } });
    if (!existing) throw AppException.notFound('Child not found', 'CHILD_NOT_FOUND');
    await this.assertSchoolAddress(customerId, dto.schoolAddressId);
    const updated = await this.children.save({ ...existing, ...dto });
    const { customerId: _cid, ...rest } = updated;
    return rest;
  }

  async deleteChild(customerId: string, childId: string) {
    const res = await this.children.delete({ id: childId, customerId });
    if (!res.affected) throw AppException.notFound('Child not found', 'CHILD_NOT_FOUND');
  }

  // ───────────────────────── Booking ─────────────────────────

  async estimate(customerId: string, dto: EstimateDto) {
    const customer = await this.getCustomer(customerId);
    const activeSub = this.hasActiveSubscription(customer);
    const route = await this.maps.routeDistance(dto.pickupLat, dto.pickupLng, dto.dropLat, dto.dropLng);
    const quote = await this.pricing.quote(route.distanceKm, dto.boxCount, dto.dabbaType ?? '');
    return {
      distanceKm: route.distanceKm,
      estimatedMinutes: route.estimatedMinutes,
      fareEstimate: activeSub ? 0 : quote.fare,
      planType: activeSub ? 'Active Monthly Plan (Paid)' : quote.planType,
      fareBreakdown: activeSub
        ? { baseFare: 0, distanceSurcharge: 0, boxCount: dto.boxCount }
        : quote.fareBreakdown,
    };
  }

  async createOrder(customerId: string, dto: CreateOrderDto) {
    const customer = await this.getCustomer(customerId);
    if (!customer.userName) {
      throw new AppException('Please complete your profile before booking', 'VALIDATION_ERROR');
    }

    let child: ChildEntity | null = null;
    if (dto.childId) {
      child = await this.children.findOne({ where: { id: dto.childId, customerId } });
      if (!child) throw AppException.notFound('Child not found', 'CHILD_NOT_FOUND');
    }

    const { pickupAddress: p, dropAddress: d } = dto;
    const activeSub = this.hasActiveSubscription(customer);
    const route = await this.maps.routeDistance(p.lat, p.lng, d.lat, d.lng);
    const quote = await this.pricing.quote(route.distanceKm, dto.boxCount, dto.dabbaType);
    const now = nowIso();
    const orderId = await this.orders.nextOrderId();
    const classFallback = child ? `Class ${child.className}${child.section ? ` ${child.section}` : ''}` : '';

    if (!activeSub) {
      const validUntil = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
      await this.customers.update(
        { id: customerId },
        {
          subscriptionStartDate: now,
          subscriptionActiveUntil: validUntil,
          lastExpiryReminderDate: null,
          updatedAt: now,
        },
      );
    }

    const order: Order = {
      orderId,
      customerId,
      customerName: customer.userName,
      customerPhone: customer.phone,
      partnerId: null,
      partner: null,
      status: 'pending',
      pickupAddress: { label: p.label, area: p.area, landmark: p.landmark ?? '', lat: p.lat, lng: p.lng },
      dropAddress: { label: d.label, area: d.area, landmark: d.landmark ?? '', lat: d.lat, lng: d.lng },
      dropTag: dto.dropTag ?? 'School',
      dabbaType: dto.dabbaType,
      weightKg: dto.weightKg ?? 1,
      boxCount: dto.boxCount,
      childId: dto.childId ?? null,
      recipientName: dto.recipientName || child?.name || customer.userName,
      recipientPhone: dto.recipientPhone || customer.phone,
      classroomNote: dto.classroomNote || classFallback,
      timeSlot: dto.timeSlot || 'Ready Now',
      paymentMethod: activeSub ? 'Monthly Subscription' : dto.paymentMethod,
      paymentCollectionPoint: activeSub ? 'Pickup' : dto.paymentCollectionPoint,
      paymentStatus: activeSub ? 'collected' : 'pending',
      planType: activeSub ? 'Active Monthly Plan (Paid)' : quote.planType,
      fare: activeSub ? 0 : quote.fare,
      partnerEarnings: quote.partnerEarnings,
      distanceKm: route.distanceKm,
      estimatedMinutes: route.estimatedMinutes,
      live: null,
      packing: { verified: false, notes: '', verifiedAt: null },
      handedOverTo: null,
      rating: null,
      ratingComment: null,
      cancelReason: null,
      cancelledBy: null,
      timeline: {
        placedAt: now,
        confirmedAt: null,
        assignedAt: null,
        acceptedAt: null,
        pickedUpAt: null,
        deliveredAt: null,
        cancelledAt: null,
      },
      createdAt: now,
      updatedAt: now,
    };
    const secrets = { customerId, pickupOtp: otp4(), dropOtp: otp4() };
    await this.orders.create(order, secrets);

    void this.notifications.notifyUser('customer', customerId, {
      title: `Order ${orderId} placed`,
      subtitle: 'Your lunch box order is placed. Assigning a delivery partner shortly.',
      category: 'order',
      orderId,
      status: 'pending',
    });
    void this.notifications.notifyAdmin({
      title: `New order ${orderId}`,
      subtitle: `${customer.userName} · ${order.boxCount} box${order.boxCount > 1 ? 'es' : ''} → ${order.dropAddress.label}`,
      category: 'order',
      orderId,
    });

    return { ...order, pickupOtp: secrets.pickupOtp, dropOtp: secrets.dropOtp };
  }

  async scheduleToday(customerId: string) {
    const customer = await this.getCustomer(customerId);
    if (!this.hasActiveSubscription(customer)) {
      throw new AppException(
        customer.subscriptionActiveUntil
          ? 'Your monthly plan has expired. Please pay ₹1800/month to resume daily deliveries.'
          : 'No active monthly plan found. Please book your monthly plan first.',
        'VALIDATION_ERROR',
      );
    }
    const existingOrders = await this.orders.listByCustomer(customerId);
    const active = existingOrders.find((o) => ACTIVE_STATUSES.includes(o.status));
    if (active) {
      const secrets = await this.orders.getSecrets(active.orderId);
      return { ...active, pickupOtp: secrets?.pickupOtp ?? null, dropOtp: secrets?.dropOtp ?? null };
    }

    const latest = existingOrders[0];
    if (!latest) {
      throw new AppException('Please select pickup and drop locations for your first delivery.', 'VALIDATION_ERROR');
    }

    const now = nowIso();
    const orderId = await this.orders.nextOrderId();
    const order: Order = {
      orderId,
      customerId,
      customerName: customer.userName || latest.customerName,
      customerPhone: customer.phone,
      partnerId: null,
      partner: null,
      status: 'pending',
      pickupAddress: latest.pickupAddress,
      dropAddress: latest.dropAddress,
      dropTag: latest.dropTag,
      dabbaType: latest.dabbaType,
      weightKg: latest.weightKg,
      boxCount: latest.boxCount,
      childId: latest.childId ?? null,
      recipientName: latest.recipientName,
      recipientPhone: latest.recipientPhone,
      classroomNote: latest.classroomNote,
      timeSlot: latest.timeSlot || '10:00 AM - 11:30 AM',
      paymentMethod: 'Monthly Subscription',
      paymentCollectionPoint: 'Pickup',
      paymentStatus: 'collected',
      planType: 'Active Monthly Plan (Paid)',
      fare: 0,
      partnerEarnings: latest.partnerEarnings,
      distanceKm: latest.distanceKm,
      estimatedMinutes: latest.estimatedMinutes,
      live: null,
      packing: { verified: false, notes: '', verifiedAt: null },
      handedOverTo: null,
      rating: null,
      ratingComment: null,
      cancelReason: null,
      cancelledBy: null,
      timeline: {
        placedAt: now,
        confirmedAt: null,
        assignedAt: null,
        acceptedAt: null,
        pickedUpAt: null,
        deliveredAt: null,
        cancelledAt: null,
      },
      createdAt: now,
      updatedAt: now,
    };
    const secrets = { customerId, pickupOtp: otp4(), dropOtp: otp4() };
    await this.orders.create(order, secrets);

    void this.notifications.notifyAdmin({
      title: `Daily Pickup ${orderId}`,
      subtitle: `${customer.userName} · ${latest.pickupAddress.label} → ${latest.dropAddress.label} (Monthly Plan)`,
      category: 'order',
      orderId,
    });
    return { ...order, pickupOtp: secrets.pickupOtp, dropOtp: secrets.dropOtp };
  }

  async listOrders(customerId: string, status: 'all' | 'active' | 'completed' | 'cancelled' = 'all') {
    const all = await this.orders.listByCustomer(customerId);
    switch (status) {
      case 'active':
        return all.filter((o) => ACTIVE_STATUSES.includes(o.status));
      case 'completed':
        return all.filter((o) => o.status === 'delivered');
      case 'cancelled':
        return all.filter((o) => o.status === 'cancelled');
      default:
        return all;
    }
  }

  private async ownOrder(customerId: string, orderId: string): Promise<Order> {
    const order = await this.orders.getOrThrow(orderId);
    if (order.customerId !== customerId) {
      throw AppException.notFound(`Order ${orderId} not found`, 'ORDER_NOT_FOUND');
    }
    return order;
  }

  async getOrder(customerId: string, orderId: string) {
    const order = await this.ownOrder(customerId, orderId);
    const secrets = await this.orders.getSecrets(orderId);
    return { ...order, pickupOtp: secrets.pickupOtp, dropOtp: secrets.dropOtp };
  }

  async cancelOrder(customerId: string, orderId: string, reason: string) {
    await this.ownOrder(customerId, orderId);
    const now = nowIso();
    const order = await this.orders.transition(orderId, (o) => {
      if (!CUSTOMER_CANCELLABLE.includes(o.status)) {
        throw invalidState('This order can no longer be cancelled because pickup has started');
      }
      return {
        status: 'cancelled',
        cancelReason: reason,
        cancelledBy: 'customer',
        timeline: { ...o.timeline, cancelledAt: now },
      };
    });
    if (order.partnerId) {
      void this.notifications.notifyUser('partner', order.partnerId, {
        title: `Order ${orderId} cancelled`,
        subtitle: 'The customer cancelled this delivery.',
        category: 'order',
        orderId,
        status: 'cancelled',
      });
    }
    void this.notifications.notifyAdmin({
      title: `Order ${orderId} cancelled by customer`,
      subtitle: reason,
      category: 'order',
      orderId,
    });
  }

  async rateOrder(customerId: string, orderId: string, rating: number, comment?: string) {
    await this.ownOrder(customerId, orderId);
    const order = await this.orders.transition(orderId, (o) => {
      if (o.status !== 'delivered') throw invalidState('You can rate only delivered orders');
      if (o.rating) throw invalidState('You have already rated this delivery');
      return { rating, ratingComment: comment ?? '' };
    });
    if (order.partnerId) {
      await this.dataSource.transaction(async (em) => {
        const repo = em.getRepository(PartnerEntity);
        const p = await repo.findOne({ where: { id: order.partnerId as string } });
        if (!p) return;
        const count = (p.ratingCount || 0) + 1;
        const avg = ((p.rating || 0) * (count - 1) + rating) / count;
        await repo.update({ id: p.id }, { rating: Math.round(avg * 10) / 10, ratingCount: count });
      });
    }
  }
}
