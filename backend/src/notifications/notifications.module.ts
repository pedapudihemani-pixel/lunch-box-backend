import { Global, Injectable, Logger, Module } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  AdminNotificationEntity,
  CustomerEntity,
  NotificationEntity,
  PartnerEntity,
} from '../database/entities';
import { FirebaseService } from '../firebase/firebase.module';
import { RealtimeService } from '../realtime/realtime.module';
import { AppException } from '../common/exceptions/app.exception';
import { nowIso } from '../common/helpers/date.helper';

export type NotificationCategory =
  | 'order'
  | 'assignment'
  | 'delivery'
  | 'payout'
  | 'chat'
  | 'announcement';

type PushType = 'order_update' | 'assignment' | 'chat' | 'payout' | 'announcement';

export interface NotifyInput {
  title: string;
  subtitle: string;
  category: NotificationCategory;
  orderId?: string | null;
  status?: string;
  persist?: boolean;
}

const PUSH_TYPE: Record<NotificationCategory, PushType> = {
  order: 'order_update',
  delivery: 'order_update',
  assignment: 'assignment',
  payout: 'payout',
  chat: 'chat',
  announcement: 'announcement',
};

const INVALID_TOKEN_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
  'messaging/invalid-argument',
]);

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger('Notifications');

  constructor(
    @InjectRepository(NotificationEntity)
    private readonly notifications: Repository<NotificationEntity>,
    @InjectRepository(AdminNotificationEntity)
    private readonly adminNotifications: Repository<AdminNotificationEntity>,
    @InjectRepository(CustomerEntity)
    private readonly customers: Repository<CustomerEntity>,
    @InjectRepository(PartnerEntity)
    private readonly partners: Repository<PartnerEntity>,
    private readonly firebase: FirebaseService,
    private readonly realtime: RealtimeService,
  ) {}

  async notifyUser(role: 'customer' | 'partner', userId: string, input: NotifyInput): Promise<void> {
    try {
      if (input.persist !== false) {
        const id = this.firebase.newId('ntf');
        await this.notifications.save({
          id,
          userRole: role,
          userId,
          title: input.title,
          subtitle: input.subtitle,
          category: input.category,
          orderId: input.orderId ?? null,
          unread: true,
          createdAt: nowIso(),
        });
      }
      if (!this.firebase.messaging) return;
      const user =
        role === 'customer'
          ? await this.customers.findOne({ where: { id: userId } })
          : await this.partners.findOne({ where: { id: userId } });
      const tokens = user?.fcmTokens || [];
      await this.push(role, userId, tokens, input);
    } catch (error) {
      this.logger.error(`notifyUser(${role}, ${userId}) failed: ${(error as Error).message}`);
    }
  }

  async notifyAdmin(input: { title: string; subtitle: string; category: string; orderId?: string | null }) {
    try {
      const doc: AdminNotificationEntity = {
        id: this.firebase.newId('adn'),
        title: input.title,
        subtitle: input.subtitle,
        category: input.category,
        orderId: input.orderId ?? null,
        unread: true,
        createdAt: nowIso(),
      };
      await this.adminNotifications.save(doc);
      this.realtime.emit('admin.notification', doc);
    } catch (error) {
      this.logger.error(`notifyAdmin failed: ${(error as Error).message}`);
    }
  }

  private async push(
    role: 'customer' | 'partner',
    userId: string,
    tokens: string[],
    input: NotifyInput,
  ): Promise<void> {
    if (!this.firebase.messaging) return;
    const unique = [...new Set(tokens.filter(Boolean))];
    if (!unique.length) return;

    const response = await this.firebase.messaging.sendEachForMulticast({
      tokens: unique,
      notification: { title: input.title, body: input.subtitle },
      data: {
        type: PUSH_TYPE[input.category],
        orderId: input.orderId ?? '',
        status: input.status ?? '',
        title: input.title,
        body: input.subtitle,
      },
      android: {
        priority: 'high',
        notification: {
          channelId: 'lunchbox_alerts',
          sound: 'default',
          defaultVibrateTimings: true,
        },
      },
      apns: { payload: { aps: { sound: 'default' } } },
    });

    const invalid = response.responses
      .map((r, i) => (!r.success && r.error && INVALID_TOKEN_CODES.has(r.error.code) ? unique[i] : null))
      .filter((t): t is string => !!t);
    if (invalid.length) {
      for (const bad of invalid) {
        await this.removeToken(role, userId, bad);
      }
    }
  }

  async registerToken(role: 'customer' | 'partner', userId: string, token: string) {
    if (role === 'customer') {
      const user = await this.customers.findOne({ where: { id: userId } });
      if (user) {
        const next = [...new Set([...(user.fcmTokens || []), token])];
        await this.customers.update({ id: userId }, { fcmTokens: next, updatedAt: nowIso() });
      }
    } else {
      const user = await this.partners.findOne({ where: { id: userId } });
      if (user) {
        const next = [...new Set([...(user.fcmTokens || []), token])];
        await this.partners.update({ id: userId }, { fcmTokens: next, updatedAt: nowIso() });
      }
    }
    return { registered: true };
  }

  async removeToken(role: 'customer' | 'partner', userId: string, token?: string) {
    if (!token) return;
    if (role === 'customer') {
      const user = await this.customers.findOne({ where: { id: userId } });
      if (user) {
        const next = (user.fcmTokens || []).filter((t) => t !== token);
        await this.customers.update({ id: userId }, { fcmTokens: next });
      }
    } else {
      const user = await this.partners.findOne({ where: { id: userId } });
      if (user) {
        const next = (user.fcmTokens || []).filter((t) => t !== token);
        await this.partners.update({ id: userId }, { fcmTokens: next });
      }
    }
  }

  async list(userId: string) {
    const rows = await this.notifications.find({
      where: { userId },
      order: { createdAt: 'DESC' },
      take: 100,
    });
    return rows.map((n) => ({
      id: n.id,
      title: n.title,
      subtitle: n.subtitle,
      category: n.category,
      orderId: n.orderId ?? null,
      unread: n.unread,
      createdAt: n.createdAt,
    }));
  }

  async markRead(userId: string, id: string) {
    const row = await this.notifications.findOne({ where: { id, userId } });
    if (!row) throw AppException.notFound('Notification not found');
    await this.notifications.update({ id }, { unread: false });
    return { id, unread: false };
  }

  async markAllRead(userId: string) {
    await this.notifications.update({ userId, unread: true }, { unread: false });
    return { unreadCount: 0 };
  }

  async broadcast(target: 'customers' | 'partners' | 'all', title: string, subtitle: string) {
    let sentCount = 0;
    if (target === 'customers' || target === 'all') {
      const list = await this.customers.find({ select: { id: true } });
      for (const c of list) {
        await this.notifyUser('customer', c.id, { title, subtitle, category: 'announcement' });
        sentCount += 1;
      }
    }
    if (target === 'partners' || target === 'all') {
      const list = await this.partners.find({ select: { id: true } });
      for (const p of list) {
        await this.notifyUser('partner', p.id, { title, subtitle, category: 'announcement' });
        sentCount += 1;
      }
    }
    return { sentCount };
  }

  async listAdmin() {
    return this.adminNotifications.find({
      order: { createdAt: 'DESC' },
      take: 100,
    });
  }

  async markAllAdminRead() {
    await this.adminNotifications.update({ unread: true }, { unread: false });
    return { unreadCount: 0 };
  }
}

@Global()
@Module({
  providers: [NotificationsService],
  exports: [NotificationsService],
})
export class NotificationsModule {}
