import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import {
  OrderEntity,
  PartnerEntity,
  PayoutEntity,
  ZoneEntity,
} from '../database/entities';
import { FirebaseService } from '../firebase/firebase.module';
import { TokenService } from '../auth/token.service';
import { OtpService } from '../auth/otp.service';
import { NotificationsService } from '../notifications/notifications.module';
import { StorageService } from '../storage/storage.module';
import { RealtimeService } from '../realtime/realtime.module';
import { invalidState, OrdersRepository, partnerDayStats } from '../orders/orders.repository';
import { AppException } from '../common/exceptions/app.exception';
import { normalizeIndianPhone } from '../common/helpers/phone.helper';
import {
  addDaysToKey,
  istDateKey,
  lastNDayKeys,
  nowIso,
  weekdayShort,
} from '../common/helpers/date.helper';
import { round1 } from '../common/helpers/geo.helper';
import {
  Order,
  PARTNER_ACTIVE_STATUSES,
  PartnerDoc,
  PayoutDoc,
} from '../common/types/domain.types';
import {
  CompleteDeliveryDto,
  DutyStatusDto,
  LocationPingDto,
  UpdatePartnerProfileDto,
  VerifyPickupDto,
} from './dto/partner.dto';

export function partnerView(p: PartnerDoc | PartnerEntity) {
  const { fcmTokens: _tokens, ...rest } = p;
  return rest;
}

@Injectable()
export class PartnerService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(PartnerEntity)
    private readonly partners: Repository<PartnerEntity>,
    @InjectRepository(PayoutEntity)
    private readonly payouts: Repository<PayoutEntity>,
    @InjectRepository(ZoneEntity)
    private readonly zones: Repository<ZoneEntity>,
    private readonly firebase: FirebaseService,
    private readonly tokens: TokenService,
    private readonly otp: OtpService,
    private readonly notifications: NotificationsService,
    private readonly storage: StorageService,
    private readonly realtime: RealtimeService,
    private readonly orders: OrdersRepository,
  ) {}

  private async getPartner(partnerId: string): Promise<PartnerEntity> {
    const partner = await this.partners.findOne({ where: { id: partnerId } });
    if (!partner) throw AppException.notFound('Partner account not found', 'PARTNER_NOT_FOUND');
    if (!partner.isActive) {
      throw AppException.forbidden('Your account is deactivated. Please contact the admin.', 'PARTNER_INACTIVE');
    }
    return partner;
  }

  private async findByPhone(phone: string): Promise<PartnerEntity> {
    const partner = await this.partners.findOne({ where: { phone } });
    if (!partner) {
      throw AppException.notFound(
        'This number is not registered as a delivery partner. Please contact the Lunch Box Vizag admin.',
        'PARTNER_NOT_REGISTERED',
      );
    }
    if (!partner.isActive) {
      throw AppException.forbidden('Your account is deactivated. Please contact the admin.', 'PARTNER_INACTIVE');
    }
    return partner;
  }

  private async ownOrder(partnerId: string, orderId: string): Promise<Order> {
    const order = await this.orders.getOrThrow(orderId);
    if (order.partnerId !== partnerId) {
      throw AppException.forbidden('This order is not assigned to you', 'ORDER_NOT_ASSIGNED_TO_YOU');
    }
    return order;
  }

  private emitPartner(p: PartnerEntity) {
    this.realtime.emit('partner.updated', partnerView(p));
  }

  // ───────────────────────── Auth ─────────────────────────

  async sendOtp(rawPhone: string) {
    const phone = normalizeIndianPhone(rawPhone);
    await this.findByPhone(phone);
    return this.otp.send('partner', phone);
  }

  async verifyOtp(rawPhone: string, code: string, fcmToken?: string) {
    const phone = normalizeIndianPhone(rawPhone);
    const partner = await this.findByPhone(phone);
    await this.otp.verify('partner', phone, code);
    if (fcmToken) await this.notifications.registerToken('partner', partner.id, fcmToken);
    return {
      ...this.tokens.issuePair(partner.id, 'partner'),
      firebaseToken: await this.tokens.firebaseToken(partner.id, 'partner'),
      partner: partnerView(partner),
    };
  }

  async refresh(refreshToken: string) {
    const id = this.tokens.verifyRefresh(refreshToken, 'partner');
    await this.getPartner(id);
    return this.tokens.issuePair(id, 'partner');
  }

  async firebaseToken(partnerId: string) {
    await this.getPartner(partnerId);
    return { firebaseToken: await this.tokens.firebaseToken(partnerId, 'partner') };
  }

  logout(partnerId: string, fcmToken?: string) {
    return this.notifications.removeToken('partner', partnerId, fcmToken);
  }

  // ───────────────────────── Profile ─────────────────────────

  async getProfile(partnerId: string) {
    const partner = await this.getPartner(partnerId);
    const orders = await this.orders.listByPartner(partnerId);
    return {
      ...partnerView(partner),
      ...partnerDayStats(orders),
      totalDeliveries: orders.filter((o) => o.status === 'delivered').length,
    };
  }

  async updateProfile(partnerId: string, dto: UpdatePartnerProfileDto) {
    await this.getPartner(partnerId);
    await this.partners.update({ id: partnerId }, { ...dto, updatedAt: nowIso() });
    const updated = await this.getPartner(partnerId);
    this.emitPartner(updated);
    return partnerView(updated);
  }

  async uploadAvatar(partnerId: string, file: Express.Multer.File | undefined) {
    await this.getPartner(partnerId);
    const avatarUrl = await this.storage.uploadAvatar('partners', partnerId, file);
    await this.partners.update({ id: partnerId }, { avatarUrl, updatedAt: nowIso() });
    return { avatarUrl };
  }

  // ───────────────────────── Dashboard & duty ─────────────────────────

  async present(partnerId: string) {
    const orders = await this.orders.listByPartner(partnerId);
    return {
      newAssignments: orders.filter((o) => o.status === 'assigned'),
      activeOrders: orders.filter((o) => PARTNER_ACTIVE_STATUSES.includes(o.status)),
    };
  }

  async dashboard(partnerId: string) {
    const partner = await this.getPartner(partnerId);
    const [orders, zones] = await Promise.all([
      this.orders.listByPartner(partnerId),
      this.zones.find({ order: { createdAt: 'ASC' } }),
    ]);
    return {
      isOnDuty: partner.isOnDuty,
      zone: partner.zone,
      rating: partner.rating,
      ...partnerDayStats(orders),
      demandZones: zones.map((z) => ({
        id: z.id,
        name: z.name,
        lat: z.lat,
        lng: z.lng,
        radiusMeters: z.radiusMeters,
      })),
      newAssignments: orders.filter((o) => o.status === 'assigned'),
      activeOrders: orders.filter((o) => PARTNER_ACTIVE_STATUSES.includes(o.status)),
    };
  }

  async setDuty(partnerId: string, dto: DutyStatusDto) {
    await this.getPartner(partnerId);
    const patch: Partial<PartnerEntity> = { isOnDuty: dto.isOnDuty, updatedAt: nowIso() };
    if (dto.lat !== undefined && dto.lng !== undefined) {
      patch.location = { lat: dto.lat, lng: dto.lng, updatedAt: nowIso() };
    }
    await this.partners.update({ id: partnerId }, patch);
    this.emitPartner(await this.getPartner(partnerId));
    return { isOnDuty: dto.isOnDuty };
  }

  async ping(partnerId: string, dto: LocationPingDto) {
    const now = nowIso();
    await this.partners.update({ id: partnerId }, { location: { lat: dto.lat, lng: dto.lng, updatedAt: now } });
    if (dto.orderId) {
      const order = await this.orders.get(dto.orderId);
      if (order && order.partnerId === partnerId && PARTNER_ACTIVE_STATUSES.includes(order.status)) {
        await this.orders.updateLive(dto.orderId, {
          lat: dto.lat,
          lng: dto.lng,
          etaMinutes: dto.etaMinutes ?? null,
          remainingKm: dto.remainingKm !== undefined ? round1(dto.remainingKm) : null,
          updatedAt: now,
        });
      }
    }
    this.realtime.emit('partner.location', {
      partnerId,
      orderId: dto.orderId ?? null,
      lat: dto.lat,
      lng: dto.lng,
      etaMinutes: dto.etaMinutes ?? null,
      remainingKm: dto.remainingKm ?? null,
      updatedAt: now,
    });
    return {};
  }

  // ───────────────────────── Delivery flow ─────────────────────────

  async getOrder(partnerId: string, orderId: string) {
    return this.ownOrder(partnerId, orderId);
  }

  async accept(partnerId: string, orderId: string) {
    await this.ownOrder(partnerId, orderId);
    const now = nowIso();
    const order = await this.orders.transition(orderId, (o) => {
      if (o.partnerId !== partnerId) throw AppException.forbidden('This order is not assigned to you', 'ORDER_NOT_ASSIGNED_TO_YOU');
      if (o.status !== 'assigned') throw invalidState('This order has already been accepted or is no longer available');
      return { status: 'arriving_pickup', timeline: { ...o.timeline, acceptedAt: now } };
    });
    void this.notifications.notifyUser('customer', order.customerId, {
      title: 'Partner is on the way',
      subtitle: `${order.partner?.name} accepted order ${orderId} and is heading to pickup.`,
      category: 'order',
      orderId,
      status: order.status,
    });
    void this.notifications.notifyAdmin({
      title: `${order.partner?.name} accepted ${orderId}`,
      subtitle: `Heading to ${order.pickupAddress.label}`,
      category: 'order',
      orderId,
    });
    return { orderId, status: order.status };
  }

  async verifyPickup(partnerId: string, orderId: string, dto: VerifyPickupDto) {
    await this.ownOrder(partnerId, orderId);
    const secrets = await this.orders.getSecrets(orderId);
    const now = nowIso();
    const order = await this.orders.transition(orderId, (o) => {
      if (o.partnerId !== partnerId) throw AppException.forbidden('This order is not assigned to you', 'ORDER_NOT_ASSIGNED_TO_YOU');
      if (o.status !== 'arriving_pickup') throw invalidState('Pickup can be verified only after accepting the order');
      if (secrets.pickupOtp !== dto.otp) throw new AppException('Invalid pickup OTP. Ask the customer for the correct OTP.', 'INVALID_OTP');
      if (dto.boxCount !== o.boxCount) {
        throw new AppException(
          `Box count mismatch. This order has ${o.boxCount} box${o.boxCount > 1 ? 'es' : ''}.`,
          'BOX_COUNT_MISMATCH',
        );
      }
      return {
        status: 'in_transit',
        paymentStatus: o.paymentCollectionPoint === 'Pickup' ? 'collected' : o.paymentStatus,
        timeline: { ...o.timeline, pickedUpAt: now },
      };
    });
    void this.notifications.notifyUser('customer', order.customerId, {
      title: 'Lunch box picked up',
      subtitle: `${order.partner?.name} picked up ${order.boxCount} box${order.boxCount > 1 ? 'es' : ''} and is heading to ${order.dropAddress.label}.`,
      category: 'order',
      orderId,
      status: order.status,
    });
    void this.notifications.notifyAdmin({
      title: `${orderId} picked up`,
      subtitle: `On the way to ${order.dropAddress.label}`,
      category: 'order',
      orderId,
    });
    const stats = partnerDayStats(await this.orders.listByPartner(partnerId));
    return { orderId, status: order.status, todayPickups: stats.todayPickups };
  }

  async completeDelivery(partnerId: string, orderId: string, dto: CompleteDeliveryDto) {
    await this.ownOrder(partnerId, orderId);
    const now = nowIso();
    const order = await this.orders.transition(orderId, (o) => {
      if (o.partnerId !== partnerId) throw AppException.forbidden('This order is not assigned to you', 'ORDER_NOT_ASSIGNED_TO_YOU');
      if (o.status !== 'in_transit') throw invalidState('Verify pickup before completing the delivery');
      return {
        status: 'delivered',
        handedOverTo: dto.handedOverTo,
        paymentStatus: 'collected',
        live:
          dto.lat !== undefined && dto.lng !== undefined
            ? { lat: dto.lat, lng: dto.lng, etaMinutes: 0, remainingKm: 0, updatedAt: now }
            : o.live,
        timeline: { ...o.timeline, deliveredAt: now },
      };
    });
    void this.notifications.notifyUser('customer', order.customerId, {
      title: 'Lunch box delivered!',
      subtitle: `Order ${orderId} was handed over to ${dto.handedOverTo}.`,
      category: 'delivery',
      orderId,
      status: order.status,
    });
    void this.notifications.notifyAdmin({
      title: `${orderId} delivered`,
      subtitle: `Handed over to ${dto.handedOverTo} at ${order.dropAddress.label}`,
      category: 'delivery',
      orderId,
    });
    const stats = partnerDayStats(await this.orders.listByPartner(partnerId));
    return {
      orderId,
      status: order.status,
      handedOverTo: order.handedOverTo,
      earnedAmount: order.partnerEarnings,
      todayDeliveries: stats.todayDeliveries,
      todayEarnings: stats.todayEarnings,
      deliveredAt: now,
    };
  }

  async history(partnerId: string, type: 'completed' | 'payouts' = 'completed') {
    await this.getPartner(partnerId);
    if (type === 'payouts') {
      return this.payouts.find({ where: { partnerId }, order: { createdAt: 'DESC' } });
    }
    const orders = await this.orders.listByPartner(partnerId);
    return orders
      .filter((o) => o.status === 'delivered')
      .sort((a, b) => String(b.timeline.deliveredAt).localeCompare(String(a.timeline.deliveredAt)));
  }

  // ───────────────────────── Earnings & payouts ─────────────────────────

  private balances(delivered: Order[], payouts: PayoutDoc[]) {
    const totalEarned = delivered.reduce((s, o) => s + o.partnerEarnings, 0);
    const totalWithdrawn = payouts.filter((p) => p.status === 'credited').reduce((s, p) => s + p.amount, 0);
    const pendingWithdrawals = payouts.filter((p) => p.status === 'processing').reduce((s, p) => s + p.amount, 0);
    return {
      availableBalance: Math.max(0, totalEarned - totalWithdrawn - pendingWithdrawals),
      totalWithdrawn,
      pendingWithdrawals,
    };
  }

  async earnings(partnerId: string, period: 'today' | 'week' | 'month' = 'today') {
    const partner = await this.getPartner(partnerId);
    const [orders, payoutList] = await Promise.all([
      this.orders.listByPartner(partnerId),
      this.payouts.find({ where: { partnerId } }),
    ]);
    const delivered = orders.filter((o) => o.status === 'delivered' && o.timeline.deliveredAt);
    const dayOf = (o: Order) => istDateKey(o.timeline.deliveredAt as string);
    const today = istDateKey();
    const week = new Set(lastNDayKeys(7));
    const month = today.slice(0, 7);

    const inPeriod = delivered.filter((o) => {
      const key = dayOf(o);
      if (period === 'today') return key === today;
      if (period === 'week') return week.has(key);
      return key.startsWith(month);
    });

    const days = lastNDayKeys(7).map((date) => {
      const list = delivered.filter((o) => dayOf(o) === date);
      return { date, amount: list.reduce((s, o) => s + o.partnerEarnings, 0), deliveries: list.length };
    });
    const max = Math.max(0, ...days.map((d) => d.amount));
    const prevStart = addDaysToKey(today, -13);
    const prevEnd = addDaysToKey(today, -7);
    const prevTotal = delivered
      .filter((o) => dayOf(o) >= prevStart && dayOf(o) <= prevEnd)
      .reduce((s, o) => s + o.partnerEarnings, 0);
    const lastTotal = days.reduce((s, d) => s + d.amount, 0);

    return {
      period,
      totalEarnings: inPeriod.reduce((s, o) => s + o.partnerEarnings, 0),
      deliveriesCompleted: inPeriod.length,
      rating: partner.rating,
      upiId: partner.upiId,
      ...this.balances(delivered, payoutList),
      weeklyGrowthPercent: prevTotal > 0 ? Math.round(((lastTotal - prevTotal) / prevTotal) * 100) : 0,
      weeklyActivity: days.map((d) => ({
        day: weekdayShort(d.date),
        date: d.date,
        amount: d.amount,
        deliveries: d.deliveries,
        ratio: max > 0 ? Math.round((d.amount / max) * 100) / 100 : 0,
        isToday: d.date === today,
      })),
    };
  }

  async withdraw(partnerId: string, amount: number, upiId: string) {
    const payout = await this.dataSource.transaction(async (em) => {
      const partnerRepo = em.getRepository(PartnerEntity);
      const orderRepo = em.getRepository(OrderEntity);
      const payoutRepo = em.getRepository(PayoutEntity);

      const partner = await partnerRepo.findOne({ where: { id: partnerId } });
      if (!partner) throw AppException.notFound('Partner account not found', 'PARTNER_NOT_FOUND');

      const [orders, payouts] = await Promise.all([
        orderRepo.find({ where: { partnerId } }),
        payoutRepo.find({ where: { partnerId } }),
      ]);
      const delivered = (orders as Order[]).filter((o) => o.status === 'delivered');
      const { availableBalance } = this.balances(delivered, payouts);
      if (amount > availableBalance) {
        throw new AppException(`You can withdraw up to ₹${availableBalance}`, 'INSUFFICIENT_BALANCE');
      }
      const now = nowIso();
      const doc: PayoutEntity = {
        payoutId: this.firebase.newId('pay'),
        partnerId,
        partnerName: partner.partnerName,
        partnerCode: partner.partnerCode,
        amount,
        upiId,
        status: 'processing',
        referenceId: '',
        note: '',
        createdAt: now,
        updatedAt: now,
      };
      await payoutRepo.save(doc);
      await partnerRepo.update({ id: partnerId }, { upiId, updatedAt: now });
      return doc;
    });

    this.realtime.emit('payout.requested', payout);
    void this.notifications.notifyAdmin({
      title: `Payout request ₹${amount}`,
      subtitle: `${payout.partnerName} (${payout.partnerCode}) → ${upiId}`,
      category: 'payout',
    });
    void this.notifications.notifyUser('partner', partnerId, {
      title: `₹${amount} payout requested`,
      subtitle: `We will transfer it to ${upiId} shortly.`,
      category: 'payout',
    });
    return payout;
  }
}
