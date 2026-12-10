import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  MessageEvent,
  Module,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Sse,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { interval, map, merge, Observable } from 'rxjs';
import { AdminService } from './admin.service';
import { TokenService } from '../auth/token.service';
import { NotificationsService } from '../notifications/notifications.module';
import { RealtimeService } from '../realtime/realtime.module';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { Roles } from '../common/decorators/auth.decorators';
import { ok, okMessage } from '../common/helpers/response.helper';
import {
  AdminCancelDto,
  AdminLoginDto,
  AdminOrdersQuery,
  AssignOrdersDto,
  BroadcastDto,
  CreatePartnerDto,
  PartnersQuery,
  PartnerStatusDto,
  PayoutsQuery,
  PricingDto,
  SearchQuery,
  UpdatePartnerDto,
  UpdatePayoutDto,
  UpdateZoneDto,
  ZoneDto,
} from './dto/admin.dto';

@ApiTags('Admin · Auth & realtime')
@Controller('admin')
export class AdminAuthController {
  constructor(
    private readonly admin: AdminService,
    private readonly tokens: TokenService,
    private readonly realtime: RealtimeService,
  ) {}

  @Post('auth/login')
  @HttpCode(HttpStatus.OK)
  login(@Body() dto: AdminLoginDto) {
    return ok(this.admin.login(dto.email, dto.password), 'Welcome back');
  }

  /** Server-Sent Events for the admin panel. EventSource cannot send headers, so the token is a query param. */
  @Sse('events')
  events(@Query('token') token: string): Observable<MessageEvent> {
    this.tokens.verifyAccess(token ?? '', 'admin');
    return merge(
      this.realtime.stream().pipe(map((e) => ({ type: e.type, data: e.data }) as MessageEvent)),
      interval(25_000).pipe(map(() => ({ type: 'ping', data: { at: Date.now() } }) as MessageEvent)),
    );
  }
}

@ApiTags('Admin')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Roles('admin')
@Controller('admin')
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly notifications: NotificationsService,
  ) {}

  @Get('auth/me')
  me() {
    return ok(this.admin.me());
  }

  @Get('dashboard')
  async dashboard() {
    return ok(await this.admin.dashboard());
  }

  // Orders
  @Get('orders')
  async listOrders(@Query() q: AdminOrdersQuery) {
    return ok(await this.admin.listOrders(q.status ?? 'all', q.search ?? '', q.date));
  }

  @Post('orders/assign')
  @HttpCode(HttpStatus.OK)
  async assign(@Body() dto: AssignOrdersDto) {
    const data = await this.admin.assign(dto);
    return ok(data, `${data.assigned.length} order${data.assigned.length > 1 ? 's' : ''} assigned`);
  }

  @Get('orders/:orderId')
  async orderDetail(@Param('orderId') orderId: string) {
    return ok(await this.admin.orderDetail(orderId));
  }

  @Post('orders/:orderId/cancel')
  @HttpCode(HttpStatus.OK)
  async cancel(@Param('orderId') orderId: string, @Body() dto: AdminCancelDto) {
    return ok(await this.admin.cancelOrder(orderId, dto.reason), 'Order cancelled');
  }

  // Customers
  @Get('customers')
  async customers(@Query() q: SearchQuery) {
    return ok(await this.admin.listCustomers(q.search ?? ''));
  }

  @Get('customers/:customerId')
  async customer(@Param('customerId') customerId: string) {
    return ok(await this.admin.customerDetail(customerId));
  }

  @Post('customers/:customerId/dispatch-today')
  @HttpCode(HttpStatus.OK)
  async dispatchToday(@Param('customerId') customerId: string) {
    return ok(await this.admin.dispatchTodayForCustomer(customerId), "Today's delivery scheduled");
  }

  // Partners
  @Get('partners')
  async partners(@Query() q: PartnersQuery) {
    return ok(await this.admin.listPartners(q.search ?? '', q.availability ?? 'all'));
  }

  @Post('partners')
  async createPartner(@Body() dto: CreatePartnerDto) {
    return ok(await this.admin.createPartner(dto), 'Delivery partner added');
  }

  @Put('partners/:partnerId')
  async updatePartner(@Param('partnerId') partnerId: string, @Body() dto: UpdatePartnerDto) {
    return ok(await this.admin.updatePartner(partnerId, dto), 'Partner updated');
  }

  @Patch('partners/:partnerId/status')
  async partnerStatus(@Param('partnerId') partnerId: string, @Body() dto: PartnerStatusDto) {
    return ok(
      await this.admin.setPartnerActive(partnerId, dto.isActive),
      dto.isActive ? 'Partner activated' : 'Partner deactivated',
    );
  }

  @Delete('partners/:partnerId')
  async deletePartner(@Param('partnerId') partnerId: string) {
    await this.admin.deletePartner(partnerId);
    return okMessage('Partner deleted');
  }

  // Payouts
  @Get('payouts')
  async payouts(@Query() q: PayoutsQuery) {
    return ok(await this.admin.listPayouts(q.status ?? 'all'));
  }

  @Patch('payouts/:payoutId')
  async updatePayout(@Param('payoutId') payoutId: string, @Body() dto: UpdatePayoutDto) {
    return ok(await this.admin.updatePayout(payoutId, dto), 'Payout updated');
  }

  // Zones
  @Get('zones')
  async zones() {
    return ok(await this.admin.listZones());
  }

  @Post('zones')
  async createZone(@Body() dto: ZoneDto) {
    return ok(await this.admin.createZone(dto), 'Zone created');
  }

  @Put('zones/:zoneId')
  async updateZone(@Param('zoneId') zoneId: string, @Body() dto: UpdateZoneDto) {
    return ok(await this.admin.updateZone(zoneId, dto), 'Zone updated');
  }

  @Delete('zones/:zoneId')
  async deleteZone(@Param('zoneId') zoneId: string) {
    await this.admin.deleteZone(zoneId);
    return okMessage('Zone deleted');
  }

  // Settings
  @Get('settings/pricing')
  async pricing() {
    return ok(await this.admin.getPricing());
  }

  @Put('settings/pricing')
  async updatePricing(@Body() dto: PricingDto) {
    return ok(await this.admin.updatePricing(dto), 'Pricing saved');
  }

  // Notifications
  @Get('notifications')
  async notificationsList() {
    return ok(await this.notifications.listAdmin());
  }

  @Patch('notifications/read-all')
  async readAll() {
    return ok(await this.notifications.markAllAdminRead());
  }

  @Post('notifications/broadcast')
  @HttpCode(HttpStatus.OK)
  async broadcast(@Body() dto: BroadcastDto) {
    const data = await this.notifications.broadcast(dto.target, dto.title, dto.subtitle);
    return ok(data, `Broadcast sent to ${data.sentCount} user${data.sentCount === 1 ? '' : 's'}`);
  }
}

@Module({
  controllers: [AdminAuthController, AdminController],
  providers: [AdminService],
})
export class AdminModule {}
