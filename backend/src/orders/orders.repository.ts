import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, MoreThanOrEqual, Repository } from 'typeorm';
import { CounterEntity, OrderEntity, OrderSecretEntity } from '../database/entities';
import { RealtimeService } from '../realtime/realtime.module';
import { AppException } from '../common/exceptions/app.exception';
import { istDateKey, nowIso } from '../common/helpers/date.helper';
import { Order, OrderSecrets, OrderStatus } from '../common/types/domain.types';

@Injectable()
export class OrdersRepository {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(OrderEntity)
    private readonly orders: Repository<OrderEntity>,
    @InjectRepository(OrderSecretEntity)
    private readonly secrets: Repository<OrderSecretEntity>,
    private readonly realtime: RealtimeService,
  ) {}

  async nextOrderId(): Promise<string> {
    const seq = await this.dataSource.transaction(async (em) => {
      const repo = em.getRepository(CounterEntity);
      const existing = await repo.findOne({ where: { name: 'orders' } });
      const next = (existing?.seq ?? 10000) + 1;
      await repo.save({ name: 'orders', seq: next });
      return next;
    });
    return `LB${seq}`;
  }

  async get(orderId: string): Promise<Order | null> {
    const row = await this.orders.findOne({ where: { orderId } });
    return row ? (row as Order) : null;
  }

  async getOrThrow(orderId: string): Promise<Order> {
    const order = await this.get(orderId);
    if (!order) throw AppException.notFound(`Order ${orderId} not found`, 'ORDER_NOT_FOUND');
    return order;
  }

  async getSecrets(orderId: string): Promise<OrderSecrets> {
    const row = await this.secrets.findOne({ where: { orderId } });
    if (!row) throw AppException.notFound(`Order ${orderId} not found`, 'ORDER_NOT_FOUND');
    return { customerId: row.customerId, pickupOtp: row.pickupOtp, dropOtp: row.dropOtp };
  }

  async listByCustomer(customerId: string): Promise<Order[]> {
    return (await this.orders.find({ where: { customerId }, order: { createdAt: 'DESC' } })) as Order[];
  }

  async listByPartner(partnerId: string): Promise<Order[]> {
    return (await this.orders.find({ where: { partnerId }, order: { createdAt: 'DESC' } })) as Order[];
  }

  async listByStatuses(statuses: OrderStatus[]): Promise<Order[]> {
    if (!statuses.length) return [];
    return (await this.orders.find({
      where: { status: In(statuses) },
      order: { createdAt: 'DESC' },
    })) as Order[];
  }

  async listRecent(limit: number): Promise<Order[]> {
    return (await this.orders.find({ order: { createdAt: 'DESC' }, take: limit })) as Order[];
  }

  async listCreatedBetween(fromIso: string, toIso?: string): Promise<Order[]> {
    const qb = this.orders
      .createQueryBuilder('o')
      .where('o.createdAt >= :fromIso', { fromIso })
      .orderBy('o.createdAt', 'DESC');
    if (toIso) qb.andWhere('o.createdAt < :toIso', { toIso });
    return (await qb.getMany()) as Order[];
  }

  async listDeliveredSince(fromIso: string): Promise<Order[]> {
    const delivered = (await this.orders.find({
      where: { status: 'delivered', updatedAt: MoreThanOrEqual(fromIso) },
    })) as Order[];
    return delivered.filter((o) => o.timeline?.deliveredAt && o.timeline.deliveredAt >= fromIso);
  }

  async countAll(): Promise<number> {
    return this.orders.count();
  }

  async countByStatus(status: OrderStatus): Promise<number> {
    return this.orders.count({ where: { status } });
  }

  async create(order: Order, secrets: OrderSecrets): Promise<void> {
    await this.dataSource.transaction(async (em) => {
      await em.getRepository(OrderEntity).save(order as OrderEntity);
      await em.getRepository(OrderSecretEntity).save({
        orderId: order.orderId,
        customerId: secrets.customerId,
        pickupOtp: secrets.pickupOtp,
        dropOtp: secrets.dropOtp,
      });
    });
    this.realtime.emit('order.created', order);
  }

  async transition(
    orderId: string,
    mutate: (order: Order) => Partial<Order>,
  ): Promise<Order> {
    const updated = await this.dataSource.transaction(async (em) => {
      const repo = em.getRepository(OrderEntity);
      const current = await repo.findOne({ where: { orderId } });
      if (!current) throw AppException.notFound(`Order ${orderId} not found`, 'ORDER_NOT_FOUND');
      const patch = { ...mutate(current as Order), updatedAt: nowIso() };
      const merged = { ...current, ...patch } as OrderEntity;
      await repo.save(merged);
      return merged as Order;
    });
    this.realtime.emit('order.updated', updated);
    return updated;
  }

  async updateLive(orderId: string, live: Order['live']): Promise<void> {
    await this.orders.update({ orderId }, { live });
  }
}

export function invalidState(message: string): AppException {
  return new AppException(message, 'INVALID_ORDER_STATE');
}

export function partnerDayStats(orders: Order[], dateKey = istDateKey()) {
  let todayPickups = 0;
  let todayDeliveries = 0;
  let todayEarnings = 0;
  for (const o of orders) {
    if (o.timeline.pickedUpAt && istDateKey(o.timeline.pickedUpAt) === dateKey) todayPickups += 1;
    if (o.status === 'delivered' && o.timeline.deliveredAt && istDateKey(o.timeline.deliveredAt) === dateKey) {
      todayDeliveries += 1;
      todayEarnings += o.partnerEarnings;
    }
  }
  return { todayPickups, todayDeliveries, todayEarnings };
}
