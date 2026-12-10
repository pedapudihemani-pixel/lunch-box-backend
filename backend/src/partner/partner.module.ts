import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Module,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { PartnerService } from './partner.service';
import { NotificationsService } from '../notifications/notifications.module';
import { AVATAR_UPLOAD_OPTIONS } from '../storage/storage.module';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { AuthUser, CurrentUser, Roles } from '../common/decorators/auth.decorators';
import { ok, okMessage } from '../common/helpers/response.helper';
import {
  FcmTokenDto,
  LogoutDto,
  RefreshTokenDto,
  SendOtpDto,
  VerifyOtpDto,
} from '../common/dto/auth.dto';
import {
  CompleteDeliveryDto,
  DutyStatusDto,
  EarningsQuery,
  HistoryQuery,
  LocationPingDto,
  UpdatePartnerProfileDto,
  VerifyPickupDto,
  WithdrawDto,
} from './dto/partner.dto';

@ApiTags('Partner · Auth')
@Controller('partner/auth')
export class PartnerAuthController {
  constructor(private readonly partners: PartnerService) {}

  @Post('send-otp')
  @HttpCode(HttpStatus.OK)
  async sendOtp(@Body() dto: SendOtpDto) {
    return ok(await this.partners.sendOtp(dto.phone), 'OTP sent successfully');
  }

  @Post('verify-otp')
  @HttpCode(HttpStatus.OK)
  async verifyOtp(@Body() dto: VerifyOtpDto) {
    return ok(await this.partners.verifyOtp(dto.phone, dto.otp, dto.fcmToken), 'Login successful');
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(@Body() dto: RefreshTokenDto) {
    return ok(await this.partners.refresh(dto.refreshToken), 'Token refreshed');
  }

  @Get('firebase-token')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Roles('partner')
  async firebaseToken(@CurrentUser() user: AuthUser) {
    return ok(await this.partners.firebaseToken(user.sub));
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Roles('partner')
  async logout(@CurrentUser() user: AuthUser, @Body() dto: LogoutDto) {
    await this.partners.logout(user.sub, dto.fcmToken);
    return okMessage('Logged out successfully');
  }
}

@ApiTags('Partner')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Roles('partner')
@Controller('partner')
export class PartnerController {
  constructor(
    private readonly partners: PartnerService,
    private readonly notifications: NotificationsService,
  ) {}

  // Profile
  @Get('profile')
  async getProfile(@CurrentUser() user: AuthUser) {
    return ok(await this.partners.getProfile(user.sub));
  }

  @Put('profile')
  async updateProfile(@CurrentUser() user: AuthUser, @Body() dto: UpdatePartnerProfileDto) {
    return ok(await this.partners.updateProfile(user.sub, dto), 'Profile updated successfully');
  }

  @Post('profile/avatar')
  @HttpCode(HttpStatus.OK)
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('avatar', AVATAR_UPLOAD_OPTIONS))
  async uploadAvatar(@CurrentUser() user: AuthUser, @UploadedFile() file?: Express.Multer.File) {
    return ok(await this.partners.uploadAvatar(user.sub, file), 'Avatar updated');
  }

  // Dashboard, duty, GPS
  @Get('dashboard')
  async dashboard(@CurrentUser() user: AuthUser) {
    return ok(await this.partners.dashboard(user.sub));
  }

  @Patch('duty-status')
  async setDuty(@CurrentUser() user: AuthUser, @Body() dto: DutyStatusDto) {
    const data = await this.partners.setDuty(user.sub, dto);
    return ok(data, data.isOnDuty ? 'You are now On Duty' : 'You are now Off Duty');
  }

  @Post('location')
  @HttpCode(HttpStatus.OK)
  async ping(@CurrentUser() user: AuthUser, @Body() dto: LocationPingDto) {
    return ok(await this.partners.ping(user.sub, dto), 'Location updated');
  }

  // Orders
  @Get('orders/present')
  async present(@CurrentUser() user: AuthUser) {
    return ok(await this.partners.present(user.sub));
  }

  @Get('orders/history')
  async history(@CurrentUser() user: AuthUser, @Query() q: HistoryQuery) {
    return ok(await this.partners.history(user.sub, q.type ?? 'completed'));
  }

  @Get('orders/:orderId')
  async getOrder(@CurrentUser() user: AuthUser, @Param('orderId') orderId: string) {
    return ok(await this.partners.getOrder(user.sub, orderId));
  }

  @Post('orders/:orderId/accept')
  @HttpCode(HttpStatus.OK)
  async accept(@CurrentUser() user: AuthUser, @Param('orderId') orderId: string) {
    return ok(await this.partners.accept(user.sub, orderId), 'Order accepted');
  }

  @Post('orders/:orderId/verify-pickup')
  @HttpCode(HttpStatus.OK)
  async verifyPickup(
    @CurrentUser() user: AuthUser,
    @Param('orderId') orderId: string,
    @Body() dto: VerifyPickupDto,
  ) {
    return ok(await this.partners.verifyPickup(user.sub, orderId, dto), 'Pickup verified');
  }

  @Post('orders/:orderId/complete-delivery')
  @HttpCode(HttpStatus.OK)
  async completeDelivery(
    @CurrentUser() user: AuthUser,
    @Param('orderId') orderId: string,
    @Body() dto: CompleteDeliveryDto,
  ) {
    return ok(await this.partners.completeDelivery(user.sub, orderId, dto), 'Delivery completed');
  }

  // Earnings & payouts
  @Get('earnings')
  async earnings(@CurrentUser() user: AuthUser, @Query() q: EarningsQuery) {
    return ok(await this.partners.earnings(user.sub, q.period ?? 'today'));
  }

  @Post('payouts/withdraw')
  @HttpCode(HttpStatus.OK)
  async withdraw(@CurrentUser() user: AuthUser, @Body() dto: WithdrawDto) {
    const payout = await this.partners.withdraw(user.sub, dto.amount, dto.upiId);
    return ok(payout, `₹${payout.amount} payout requested`);
  }

  // Notifications
  @Post('fcm-token')
  @HttpCode(HttpStatus.OK)
  async registerFcm(@CurrentUser() user: AuthUser, @Body() dto: FcmTokenDto) {
    return ok(await this.notifications.registerToken('partner', user.sub, dto.fcmToken));
  }

  @Get('notifications')
  async listNotifications(@CurrentUser() user: AuthUser) {
    return ok(await this.notifications.list(user.sub));
  }

  @Patch('notifications/read-all')
  async readAll(@CurrentUser() user: AuthUser) {
    return ok(await this.notifications.markAllRead(user.sub));
  }

  @Patch('notifications/:id/read')
  async readOne(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return ok(await this.notifications.markRead(user.sub, id));
  }
}

@Module({
  controllers: [PartnerAuthController, PartnerController],
  providers: [PartnerService],
})
export class PartnerModule {}
