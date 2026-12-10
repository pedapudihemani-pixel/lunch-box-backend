import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Injectable,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { OrderMessageEntity } from '../database/entities';
import { FirebaseService } from '../firebase/firebase.module';
import { NotificationsService } from '../notifications/notifications.module';
import { RealtimeService } from '../realtime/realtime.module';
import { OrdersRepository } from './orders.repository';
import { AppException } from '../common/exceptions/app.exception';
import { AuthUser, CurrentUser, Roles } from '../common/decorators/auth.decorators';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ok } from '../common/helpers/response.helper';
import { Order, PARTNER_OPEN_STATUSES } from '../common/types/domain.types';

class SendMessageDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'Message cannot be empty' })
  @MaxLength(1000)
  text: string;
}

@Injectable()
export class ChatService {
  constructor(
    @InjectRepository(OrderMessageEntity)
    private readonly messages: Repository<OrderMessageEntity>,
    private readonly firebase: FirebaseService,
    private readonly orders: OrdersRepository,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeService,
  ) {}

  private async authorize(orderId: string, user: AuthUser): Promise<Order> {
    const order = await this.orders.getOrThrow(orderId);
    const allowed =
      (user.role === 'customer' && order.customerId === user.sub) ||
      (user.role === 'partner' && order.partnerId === user.sub);
    if (!allowed) throw AppException.forbidden('You are not part of this order');
    return order;
  }

  async list(orderId: string, user: AuthUser) {
    await this.authorize(orderId, user);
    const rows = await this.messages.find({
      where: { orderId },
      order: { sentAtMs: 'ASC' },
    });
    return rows.map((m) => this.view(m));
  }

  async send(orderId: string, user: AuthUser, text: string) {
    const order = await this.authorize(orderId, user);
    if (!PARTNER_OPEN_STATUSES.includes(order.status)) {
      throw new AppException('Chat is available only while the delivery is in progress', 'INVALID_ORDER_STATE');
    }
    const isCustomer = user.role === 'customer';
    const senderName = isCustomer ? order.customerName : order.partner?.name || 'Delivery partner';
    const message: OrderMessageEntity = {
      id: this.firebase.newId('msg'),
      orderId,
      senderRole: isCustomer ? 'customer' : 'partner',
      senderId: user.sub,
      senderName,
      text,
      sentAtMs: Date.now(),
      readByCustomer: isCustomer,
      readByPartner: !isCustomer,
    };
    await this.messages.save(message);
    const payload = this.view(message);
    this.realtime.emit('order.message', payload);

    const recipientRole = isCustomer ? 'partner' : 'customer';
    const recipientId = isCustomer ? order.partnerId : order.customerId;
    if (recipientId) {
      void this.notifications.notifyUser(recipientRole, recipientId, {
        title: `Message from ${senderName}`,
        subtitle: text,
        category: 'chat',
        orderId,
        persist: false,
      });
    }
    return payload;
  }

  async markRead(orderId: string, user: AuthUser) {
    await this.authorize(orderId, user);
    if (user.role === 'customer') {
      await this.messages.update({ orderId, readByCustomer: false }, { readByCustomer: true });
    } else {
      await this.messages.update({ orderId, readByPartner: false }, { readByPartner: true });
    }
    return { unreadCount: 0 };
  }

  private view(m: OrderMessageEntity) {
    return {
      id: m.id,
      orderId: m.orderId,
      senderRole: m.senderRole,
      senderId: m.senderId,
      senderName: m.senderName,
      text: m.text,
      sentAtMs: Number(m.sentAtMs),
    };
  }
}

@ApiTags('Order chat')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Roles('customer', 'partner')
@Controller('orders')
export class ChatController {
  constructor(private readonly chat: ChatService) {}

  @Get(':orderId/messages')
  async list(@Param('orderId') orderId: string, @CurrentUser() user: AuthUser) {
    return ok(await this.chat.list(orderId, user));
  }

  @Post(':orderId/messages')
  @HttpCode(HttpStatus.OK)
  async send(
    @Param('orderId') orderId: string,
    @CurrentUser() user: AuthUser,
    @Body() body: SendMessageDto,
  ) {
    return ok(await this.chat.send(orderId, user, body.text), 'Message sent');
  }

  @Post(':orderId/messages/read')
  @HttpCode(HttpStatus.OK)
  async markRead(@Param('orderId') orderId: string, @CurrentUser() user: AuthUser) {
    return ok(await this.chat.markRead(orderId, user));
  }
}
