import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { timingSafeEqual } from 'crypto';
import {
  ChildEntity,
  CounterEntity,
  CustomerEntity,
  OrderEntity,
  OrderMessageEntity,
  PartnerEntity,
  PayoutEntity,
  SavedAddressEntity,
  ZoneEntity,
} from '../database/entities';
import { appConfig } from '../config/app.config';
import { FirebaseService } from '../firebase/firebase.module';
import { TokenService } from '../auth/token.service';
import { NotificationsService } from '../notifications/notifications.module';
import { PricingService } from '../pricing/pricing.module';
import { RealtimeService } from '../realtime/realtime.module';
import { invalidState, OrdersRepository, partnerDayStats } from '../orders/orders.repository';
import { partnerView } from '../partner/partner.service';
import { AppException } from '../common/exceptions/app.exception';
import { normalizeIndianPhone } from '../common/helpers/phone.helper';
import {
  addDaysToKey,
  istDateKey,
  istDayStartIso,
  lastNDayKeys,
  nowIso,
  weekdayShort,
} from '../common/helpers/date.helper';
import {
  ACTIVE_STATUSES,
  Order,
  OrderStatus,
  PARTNER_OPEN_STATUSES,
  UNASSIGNED_STATUSES,
} from '../common/types/domain.types';
import {
  AssignOrdersDto,
  CreatePartnerDto,
  PricingDto,
  UpdatePartnerDto,
  UpdatePayoutDto,
  UpdateZoneDto,
  ZoneDto,
} from './dto/admin.dto';

const ALL_STATUSES: OrderStatus[] = [
  'pending',
  'confirmed',
  'assigned',
  'arriving_pickup',
  'in_transit',
  'delivered',
  'cancelled',
];

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

@Injectable()
export class AdminService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(CustomerEntity)
    private readonly customers: Repository<CustomerEntity>,
    @InjectRepository(SavedAddressEntity)
    private readonly addresses: Repository<SavedAddressEntity>,
    @InjectRepository(ChildEntity)
    private readonly children: Repository<ChildEntity>,
    @InjectRepository(PartnerEntity)
    private readonly partners: Repository<PartnerEntity>,
    @InjectRepository(OrderEntity)
    private readonly orderEntities: Repository<OrderEntity>,
    @InjectRepository(OrderMessageEntity)
    private readonly messages: Repository<OrderMessageEntity>,
    @InjectRepository(PayoutEntity)
    private readonly payouts: Repository<PayoutEntity>,
    @InjectRepository(ZoneEntity)
    private readonly zones: Repository<ZoneEntity>,
    private readonly firebase: FirebaseService,
    private readonly tokens: TokenService,
    private readonly notifications: NotificationsService,
    private readonly pricing: PricingService,
    private readonly realtime: RealtimeService,
    private readonly orders: OrdersRepository,
  ) {}

  private get adminProfile() {
    return { id: 'admin', name: appConfig.adminName, email: appConfig.adminEmail, role: 'Super Admin' };
  }

  // ───────────────────────── Auth ─────────────────────────

  login(email: string, password: string) {
    const emailOk = email.toLowerCase() === appConfig.adminEmail.toLowerCase();
    if (!emailOk || !safeEqual(password, appConfig.adminPassword)) {
      throw AppException.unauthorized('Incorrect email or password', 'INVALID_CREDENTIALS');
    }
    return { accessToken: this.tokens.issueAccess('admin', 'admin'), admin: this.adminProfile };
  }

  me() {
    return this.adminProfile;
  }

  // ───────────────────────── Dashboard ─────────────────────────

  async dashboard() {
    const today = istDateKey();
    const days = lastNDayKeys(7);
    const weekStart = istDayStartIso(days[0]);
    const todayStart = istDayStartIso(today);

    const [
      totalOrders,
      statusCountsList,
      recentWeek,
      deliveredWeek,
      unassigned,
      openOrders,
      totalCustomers,
      partnerList,
      processingPayouts,
      deliveredAll,
      recentOrders,
    ] = await Promise.all([
      this.orders.countAll(),
      Promise.all(ALL_STATUSES.map((s) => this.orders.countByStatus(s))),
      this.orders.listCreatedBetween(weekStart),
      this.orders.listDeliveredSince(weekStart),
      this.orders.listByStatuses(UNASSIGNED_STATUSES),
      this.orders.listByStatuses(PARTNER_OPEN_STATUSES),
      this.customers.count(),
      this.partners.find(),
      this.payouts.find({ where: { status: 'processing' } }),
      this.orderEntities.find({ where: { status: 'delivered' }, select: { fare: true } }),
      this.orders.listRecent(8),
    ]);

    const statusCounts = Object.fromEntries(ALL_STATUSES.map((s, i) => [s, statusCountsList[i]]));
    const activeCount = this.countByPartner(openOrders);
    const deliveredTodayList = deliveredWeek.filter((o) => (o.timeline.deliveredAt as string) >= todayStart);

    const last7Days = days.map((date) => {
      const created = recentWeek.filter((o) => istDateKey(o.createdAt) === date);
      const delivered = deliveredWeek.filter((o) => istDateKey(o.timeline.deliveredAt as string) === date);
      return {
        date,
        day: weekdayShort(date),
        orders: created.length,
        delivered: delivered.length,
        revenue: delivered.reduce((s, o) => s + o.fare, 0),
      };
    });

    const onDuty = partnerList.filter((p) => p.isActive && p.isOnDuty);

    return {
      kpis: {
        totalOrders,
        todayOrders: recentWeek.filter((o) => istDateKey(o.createdAt) === today).length,
        pendingOrders: statusCounts.pending,
        activeOrders: openOrders.length + statusCounts.pending + statusCounts.confirmed,
        deliveredToday: deliveredTodayList.length,
        totalCustomers,
        totalPartners: partnerList.length,
        onDutyPartners: onDuty.length,
        revenueToday: deliveredTodayList.reduce((s, o) => s + o.fare, 0),
        revenueTotal: deliveredAll.reduce((s, d) => s + (d.fare || 0), 0),
        pendingPayoutsAmount: processingPayouts.reduce((s, d) => s + (d.amount || 0), 0),
      },
      statusCounts,
      last7Days,
      schoolBatches: this.schoolBatches(unassigned),
      recentOrders,
      onDutyPartners: onDuty.map((p) => ({ ...partnerView(p), activeOrderCount: activeCount[p.id] || 0 })),
    };
  }

  private countByPartner(orders: Order[]): Record<string, number> {
    return orders.reduce<Record<string, number>>((acc, o) => {
      if (o.partnerId) acc[o.partnerId] = (acc[o.partnerId] || 0) + 1;
      return acc;
    }, {});
  }

  private schoolBatches(orders: Order[]) {
    const groups = new Map<string, { dropLabel: string; lat: number; lng: number; orderCount: number; boxCount: number; orderIds: string[] }>();
    for (const o of orders) {
      const key = `${o.dropAddress.label.toLowerCase()}|${o.dropAddress.lat.toFixed(3)}|${o.dropAddress.lng.toFixed(3)}`;
      const g = groups.get(key) || {
        dropLabel: o.dropAddress.label,
        lat: o.dropAddress.lat,
        lng: o.dropAddress.lng,
        orderCount: 0,
        boxCount: 0,
        orderIds: [],
      };
      g.orderCount += 1;
      g.boxCount += o.boxCount;
      g.orderIds.push(o.orderId);
      groups.set(key, g);
    }
    return [...groups.values()].sort((a, b) => b.orderCount - a.orderCount);
  }

  // ───────────────────────── Orders ─────────────────────────

  async listOrders(status = 'all', search = '', date?: string) {
    let list: Order[];
    if (status !== 'all') {
      list = await this.orders.listByStatuses([status as OrderStatus]);
    } else if (date) {
      list = await this.orders.listCreatedBetween(istDayStartIso(date), istDayStartIso(addDaysToKey(date, 1)));
    } else {
      list = await this.orders.listRecent(500);
    }
    if (date) list = list.filter((o) => istDateKey(o.createdAt) === date);
    const q = search.toLowerCase();
    if (q) {
      list = list.filter((o) =>
        [o.orderId, o.customerName, o.customerPhone, o.recipientName, o.dropAddress.label, o.pickupAddress.area, o.partner?.name ?? '']
          .some((v) => v.toLowerCase().includes(q)),
      );
    }
    return list;
  }

  async orderDetail(orderId: string) {
    const order = await this.orders.getOrThrow(orderId);
    const [c, messageList] = await Promise.all([
      this.customers.findOne({ where: { id: order.customerId } }),
      this.messages.find({ where: { orderId }, order: { sentAtMs: 'ASC' } }),
    ]);
    return {
      ...order,
      customer: c
        ? { id: c.id, userName: c.userName, phone: c.phone, email: c.email, avatarUrl: c.avatarUrl, createdAt: c.createdAt }
        : null,
      messages: messageList.map((m) => ({ ...m, sentAtMs: Number(m.sentAtMs) })),
    };
  }

  async assign(dto: AssignOrdersDto) {
    const partner = await this.partners.findOne({ where: { id: dto.partnerId } });
    if (!partner) throw AppException.notFound('Partner not found', 'PARTNER_NOT_FOUND');
    if (!partner.isActive) throw AppException.forbidden('This partner is deactivated', 'PARTNER_INACTIVE');
    if (!partner.isOnDuty) {
      throw new AppException(`${partner.partnerName} is off duty. Choose an on-duty partner.`, 'PARTNER_OFF_DUTY');
    }

    const snapshot = {
      id: partner.id,
      name: partner.partnerName,
      partnerCode: partner.partnerCode,
      phone: partner.phone,
      rating: partner.rating,
      vehicleType: partner.vehicleType,
      vehicleNumber: partner.vehicleNumber,
      avatarUrl: partner.avatarUrl,
    };
    const ids = [...new Set(dto.orderIds)];
    const assigned: Order[] = [];
    const previousPartners = new Map<string, string[]>();

    for (const orderId of ids) {
      const now = nowIso();
      let previous = null as string | null;
      const order = await this.orders.transition(orderId, (o) => {
        if (!['pending', 'confirmed', 'assigned'].includes(o.status)) {
          throw invalidState(`Order ${orderId} cannot be assigned (status: ${o.status})`);
        }
        previous = o.partnerId && o.partnerId !== partner.id ? o.partnerId : null;
        return {
          status: 'assigned',
          partnerId: partner.id,
          partner: snapshot,
          timeline: { ...o.timeline, assignedAt: now, confirmedAt: o.timeline.confirmedAt ?? now },
        };
      });
      assigned.push(order);
      if (previous) previousPartners.set(previous, [...(previousPartners.get(previous) || []), orderId]);

      void this.notifications.notifyUser('customer', order.customerId, {
        title: 'Delivery partner assigned',
        subtitle: `${partner.partnerName} (${partner.partnerCode}) will pick up order ${orderId}.`,
        category: 'order',
        orderId,
        status: 'assigned',
      });
    }

    const boxes = assigned.reduce((s, o) => s + o.boxCount, 0);
    void this.notifications.notifyUser('partner', partner.id, {
      title: assigned.length === 1 ? `New order ${assigned[0].orderId} assigned` : `${assigned.length} new orders assigned`,
      subtitle: `${boxes} lunch box${boxes > 1 ? 'es' : ''} → ${[...new Set(assigned.map((o) => o.dropAddress.label))].join(', ')}. Tap to accept.`,
      category: 'assignment',
      orderId: assigned[0].orderId,
      status: 'assigned',
    });
    for (const [prevId, orderIds] of previousPartners) {
      void this.notifications.notifyUser('partner', prevId, {
        title: 'Assignment changed',
        subtitle: `Order ${orderIds.join(', ')} was reassigned by the admin.`,
        category: 'assignment',
        orderId: orderIds[0],
      });
    }
    return { assigned };
  }

  async cancelOrder(orderId: string, reason: string) {
    const now = nowIso();
    const order = await this.orders.transition(orderId, (o) => {
      if (o.status === 'delivered' || o.status === 'cancelled') {
        throw invalidState(`Order is already ${o.status}`);
      }
      return { status: 'cancelled', cancelReason: reason, cancelledBy: 'admin', timeline: { ...o.timeline, cancelledAt: now } };
    });
    void this.notifications.notifyUser('customer', order.customerId, {
      title: `Order ${orderId} cancelled`,
      subtitle: reason,
      category: 'order',
      orderId,
      status: 'cancelled',
    });
    if (order.partnerId) {
      void this.notifications.notifyUser('partner', order.partnerId, {
        title: `Order ${orderId} cancelled`,
        subtitle: 'The admin cancelled this delivery.',
        category: 'order',
        orderId,
        status: 'cancelled',
      });
    }
    return order;
  }

  // ───────────────────────── Customers ─────────────────────────

  private subscriptionMeta(c: CustomerEntity) {
    const active = Boolean(c.subscriptionActiveUntil && Date.parse(c.subscriptionActiveUntil) > Date.now());
    const startDate =
      c.subscriptionStartDate ??
      (c.subscriptionActiveUntil
        ? new Date(Date.parse(c.subscriptionActiveUntil) - 30 * 24 * 60 * 60 * 1000).toISOString()
        : null);
    const daysLeft = active && c.subscriptionActiveUntil
      ? Math.max(0, Math.ceil((Date.parse(c.subscriptionActiveUntil) - Date.now()) / (24 * 60 * 60 * 1000)))
      : 0;
    return {
      hasActiveSubscription: active,
      subscriptionExpired: Boolean(c.subscriptionActiveUntil && !active),
      subscriptionStartDate: startDate,
      subscriptionActiveUntil: c.subscriptionActiveUntil ?? null,
      subscriptionDaysLeft: daysLeft,
    };
  }

  async listCustomers(search = '') {
    const [customerList, orderRows] = await Promise.all([
      this.customers.find({ order: { createdAt: 'DESC' }, take: 1000 }),
      this.orderEntities.find({ select: { customerId: true, orderId: true, status: true } }),
    ]);
    const counts: Record<string, number> = {};
    const activeOrderByCustomer: Record<string, string> = {};
    orderRows.forEach((d) => {
      counts[d.customerId] = (counts[d.customerId] || 0) + 1;
      if (ACTIVE_STATUSES.includes(d.status as any) && !activeOrderByCustomer[d.customerId]) {
        activeOrderByCustomer[d.customerId] = d.orderId;
      }
    });
    const q = search.toLowerCase();
    return customerList
      .filter((c) => !q || [c.userName, c.phone, c.email].some((v) => (v || '').toLowerCase().includes(q)))
      .map((c) => ({
        id: c.id,
        userName: c.userName,
        phone: c.phone,
        email: c.email,
        avatarUrl: c.avatarUrl,
        totalOrders: counts[c.id] || 0,
        activeOrderId: activeOrderByCustomer[c.id] ?? null,
        ...this.subscriptionMeta(c),
        createdAt: c.createdAt,
      }));
  }

  async customerDetail(customerId: string) {
    const c = await this.customers.findOne({ where: { id: customerId } });
    if (!c) throw AppException.notFound('Customer not found', 'CUSTOMER_NOT_FOUND');
    const [addresses, children, orders] = await Promise.all([
      this.addresses.find({ where: { customerId }, order: { createdAt: 'ASC' } }),
      this.children.find({ where: { customerId }, order: { createdAt: 'ASC' } }),
      this.orders.listByCustomer(customerId),
    ]);
    const activeOrder = orders.find((o) => ACTIVE_STATUSES.includes(o.status));
    return {
      id: c.id,
      userName: c.userName,
      phone: c.phone,
      email: c.email,
      avatarUrl: c.avatarUrl,
      totalOrders: orders.length,
      savedAddressCount: addresses.length,
      childrenCount: children.length,
      activeOrderId: activeOrder?.orderId ?? null,
      ...this.subscriptionMeta(c),
      createdAt: c.createdAt,
      addresses: addresses.map(({ customerId: _cid, ...rest }) => rest),
      children: children.map(({ customerId: _cid, ...rest }) => rest),
      orders,
    };
  }

  async dispatchTodayForCustomer(customerId: string) {
    const c = await this.customers.findOne({ where: { id: customerId } });
    if (!c) throw AppException.notFound('Customer not found', 'CUSTOMER_NOT_FOUND');
    const meta = this.subscriptionMeta(c);
    if (!meta.hasActiveSubscription) {
      throw new AppException(
        meta.subscriptionExpired
          ? 'Monthly plan expired — service is paused until the customer renews ₹1800/month'
          : 'Customer does not have an active monthly plan',
        'VALIDATION_ERROR',
      );
    }
    const existingOrders = await this.orders.listByCustomer(customerId);
    const active = existingOrders.find((o) => ACTIVE_STATUSES.includes(o.status));
    if (active) return active;

    const latest = existingOrders[0];
    if (!latest) {
      throw new AppException('Customer has no previous route to dispatch', 'VALIDATION_ERROR');
    }

    const now = nowIso();
    const orderId = await this.orders.nextOrderId();
    const pickupOtp = String(Math.floor(1000 + Math.random() * 9000));
    const dropOtp = String(Math.floor(1000 + Math.random() * 9000));
    const order: Order = {
      orderId,
      customerId: c.id,
      customerName: c.userName || latest.customerName,
      customerPhone: c.phone,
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
      timeSlot: latest.timeSlot || 'Ready Now',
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
    const secrets = { customerId: c.id, pickupOtp, dropOtp };
    await this.orders.create(order, secrets);
    void this.notifications.notifyUser('customer', c.id, {
      title: `Today's Lunch Box Delivery #${orderId}`,
      subtitle: 'Your daily subscription pickup is scheduled. Open the app to track your delivery partner.',
      category: 'order',
      orderId,
      status: 'pending',
    });
    return { ...order, pickupOtp: secrets.pickupOtp, dropOtp: secrets.dropOtp };
  }

  // ───────────────────────── Partners ─────────────────────────

  async listPartners(search = '', availability = 'all') {
    const todayStart = istDayStartIso(istDateKey());
    const [partnerList, open, deliveredToday] = await Promise.all([
      this.partners.find(),
      this.orders.listByStatuses(PARTNER_OPEN_STATUSES),
      this.orders.listDeliveredSince(todayStart),
    ]);
    const active = this.countByPartner(open);
    const q = search.toLowerCase();
    return partnerList
      .filter((p) => {
        if (availability === 'on_duty') return p.isActive && p.isOnDuty;
        if (availability === 'off_duty') return p.isActive && !p.isOnDuty;
        if (availability === 'inactive') return !p.isActive;
        return true;
      })
      .filter((p) => !q || [p.partnerName, p.phone, p.partnerCode, p.zone, p.vehicleNumber].some((v) => (v || '').toLowerCase().includes(q)))
      .sort((a, b) => a.partnerCode.localeCompare(b.partnerCode))
      .map((p) => {
        const stats = partnerDayStats(deliveredToday.filter((o) => o.partnerId === p.id));
        return {
          ...partnerView(p),
          activeOrderCount: active[p.id] || 0,
          todayDeliveries: stats.todayDeliveries,
          todayEarnings: stats.todayEarnings,
        };
      });
  }

  private async assertPhoneFree(phone: string, exceptId?: string) {
    const existing = await this.partners.findOne({ where: { phone } });
    if (existing && existing.id !== exceptId) {
      throw AppException.conflict('A partner with this phone number already exists');
    }
  }

  async createPartner(dto: CreatePartnerDto) {
    const phone = normalizeIndianPhone(dto.phone);
    await this.assertPhoneFree(phone);
    const seq = await this.dataSource.transaction(async (em) => {
      const repo = em.getRepository(CounterEntity);
      const existing = await repo.findOne({ where: { name: 'partners' } });
      const next = (existing?.seq ?? 0) + 1;
      await repo.save({ name: 'partners', seq: next });
      return next;
    });
    const now = nowIso();
    const partner: PartnerEntity = {
      id: this.firebase.newId('ptn'),
      partnerCode: `LBV-${String(seq).padStart(3, '0')}`,
      partnerName: dto.partnerName,
      phone,
      email: dto.email ?? '',
      avatarUrl: '',
      zone: dto.zone,
      vehicleType: dto.vehicleType,
      vehicleNumber: dto.vehicleNumber,
      upiId: dto.upiId ?? '',
      rating: 0,
      ratingCount: 0,
      isOnDuty: false,
      isActive: true,
      location: null,
      fcmTokens: [],
      createdAt: now,
      updatedAt: now,
    };
    await this.partners.save(partner);
    this.realtime.emit('partner.updated', partnerView(partner));
    return partnerView(partner);
  }

  private async getPartnerDoc(partnerId: string): Promise<PartnerEntity> {
    const partner = await this.partners.findOne({ where: { id: partnerId } });
    if (!partner) throw AppException.notFound('Partner not found', 'PARTNER_NOT_FOUND');
    return partner;
  }

  async updatePartner(partnerId: string, dto: UpdatePartnerDto) {
    await this.getPartnerDoc(partnerId);
    const patch: Partial<PartnerEntity> = { ...dto, updatedAt: nowIso() };
    if (dto.phone) {
      patch.phone = normalizeIndianPhone(dto.phone);
      await this.assertPhoneFree(patch.phone, partnerId);
    }
    await this.partners.update({ id: partnerId }, patch);
    const updated = partnerView(await this.getPartnerDoc(partnerId));
    this.realtime.emit('partner.updated', updated);
    return updated;
  }

  async setPartnerActive(partnerId: string, isActive: boolean) {
    await this.getPartnerDoc(partnerId);
    if (!isActive) {
      const open = (await this.orders.listByPartner(partnerId)).filter((o) => PARTNER_OPEN_STATUSES.includes(o.status));
      if (open.length) throw invalidState('Reassign or finish this partner’s open orders before deactivating');
    }
    const patch: Partial<PartnerEntity> = { isActive, updatedAt: nowIso() };
    if (!isActive) {
      patch.isOnDuty = false;
      patch.fcmTokens = [];
    }
    await this.partners.update({ id: partnerId }, patch);
    const updated = partnerView(await this.getPartnerDoc(partnerId));
    this.realtime.emit('partner.updated', updated);
    return updated;
  }

  async deletePartner(partnerId: string) {
    await this.getPartnerDoc(partnerId);
    const open = (await this.orders.listByPartner(partnerId)).filter((o) => PARTNER_OPEN_STATUSES.includes(o.status));
    if (open.length) throw invalidState('This partner has open orders. Reassign them before deleting.');
    await this.partners.delete({ id: partnerId });
    this.realtime.emit('partner.updated', { id: partnerId, deleted: true });
  }

  // ───────────────────────── Payouts ─────────────────────────

  async listPayouts(status = 'all') {
    const rows = await this.payouts.find({ order: { createdAt: 'DESC' }, take: 500 });
    return rows.filter((p) => status === 'all' || p.status === status);
  }

  async updatePayout(payoutId: string, dto: UpdatePayoutDto) {
    const payout = await this.dataSource.transaction(async (em) => {
      const repo = em.getRepository(PayoutEntity);
      const current = await repo.findOne({ where: { payoutId } });
      if (!current) throw AppException.notFound('Payout not found', 'PAYOUT_NOT_FOUND');
      if (current.status !== 'processing') throw invalidState(`Payout is already ${current.status}`);
      const updated: PayoutEntity = {
        ...current,
        status: dto.status,
        referenceId: dto.referenceId ?? '',
        note: dto.note ?? '',
        updatedAt: nowIso(),
      };
      await repo.save(updated);
      return updated;
    });
    void this.notifications.notifyUser('partner', payout.partnerId, {
      title: payout.status === 'credited' ? `₹${payout.amount} credited` : `₹${payout.amount} payout failed`,
      subtitle:
        payout.status === 'credited'
          ? `Transferred to ${payout.upiId}${payout.referenceId ? ` · Ref ${payout.referenceId}` : ''}`
          : payout.note || 'The amount is back in your available balance.',
      category: 'payout',
    });
    return payout;
  }

  // ───────────────────────── Zones & pricing ─────────────────────────

  async listZones() {
    return this.zones.find({ order: { createdAt: 'ASC' } });
  }

  async createZone(dto: ZoneDto) {
    const zone: ZoneEntity = { id: this.firebase.newId('zon'), ...dto, createdAt: nowIso() };
    await this.zones.save(zone);
    return zone;
  }

  async updateZone(zoneId: string, dto: UpdateZoneDto) {
    const existing = await this.zones.findOne({ where: { id: zoneId } });
    if (!existing) throw AppException.notFound('Zone not found', 'ZONE_NOT_FOUND');
    return this.zones.save({ ...existing, ...dto });
  }

  async deleteZone(zoneId: string) {
    const res = await this.zones.delete({ id: zoneId });
    if (!res.affected) throw AppException.notFound('Zone not found', 'ZONE_NOT_FOUND');
  }

  getPricing() {
    return this.pricing.get();
  }

  updatePricing(dto: PricingDto) {
    return this.pricing.update(dto);
  }
}
