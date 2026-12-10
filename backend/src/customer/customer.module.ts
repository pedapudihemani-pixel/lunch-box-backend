import {
  Body,
  Controller,
  Delete,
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
import { CustomerService } from './customer.service';
import { NotificationsService } from '../notifications/notifications.module';
import { AVATAR_UPLOAD_OPTIONS } from '../storage/storage.module';
import { MapsModule } from '../maps/maps.module';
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
  AddressDto,
  CancelOrderDto,
  ChildDto,
  CreateOrderDto,
  EstimateDto,
  OrderStatusQuery,
  RateOrderDto,
  UpdateAddressDto,
  UpdateChildDto,
  UpdateCustomerProfileDto,
} from './dto/customer.dto';

@ApiTags('Customer · Auth')
@Controller('customer/auth')
export class CustomerAuthController {
  constructor(private readonly customers: CustomerService) {}

  @Post('send-otp')
  @HttpCode(HttpStatus.OK)
  async sendOtp(@Body() dto: SendOtpDto) {
    return ok(await this.customers.sendOtp(dto.phone), 'OTP sent successfully');
  }

  @Post('verify-otp')
  @HttpCode(HttpStatus.OK)
  async verifyOtp(@Body() dto: VerifyOtpDto) {
    return ok(await this.customers.verifyOtp(dto.phone, dto.otp, dto.fcmToken), 'Login successful');
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(@Body() dto: RefreshTokenDto) {
    return ok(await this.customers.refresh(dto.refreshToken), 'Token refreshed');
  }

  @Get('firebase-token')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Roles('customer')
  async firebaseToken(@CurrentUser() user: AuthUser) {
    return ok(await this.customers.firebaseToken(user.sub));
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Roles('customer')
  async logout(@CurrentUser() user: AuthUser, @Body() dto: LogoutDto) {
    await this.customers.logout(user.sub, dto.fcmToken);
    return okMessage('Logged out successfully');
  }
}

@ApiTags('Customer')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Roles('customer')
@Controller('customer')
export class CustomerController {
  constructor(
    private readonly customers: CustomerService,
    private readonly notifications: NotificationsService,
  ) {}

  // Profile
  @Get('profile')
  async getProfile(@CurrentUser() user: AuthUser) {
    return ok(await this.customers.getProfile(user.sub));
  }

  @Put('profile')
  async updateProfile(@CurrentUser() user: AuthUser, @Body() dto: UpdateCustomerProfileDto) {
    return ok(await this.customers.updateProfile(user.sub, dto), 'Profile updated successfully');
  }

  @Post('profile/avatar')
  @HttpCode(HttpStatus.OK)
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('avatar', AVATAR_UPLOAD_OPTIONS))
  async uploadAvatar(@CurrentUser() user: AuthUser, @UploadedFile() file?: Express.Multer.File) {
    return ok(await this.customers.uploadAvatar(user.sub, file), 'Avatar updated');
  }

  // Addresses
  @Get('addresses')
  async listAddresses(@CurrentUser() user: AuthUser) {
    return ok(await this.customers.listAddresses(user.sub));
  }

  @Post('addresses')
  async addAddress(@CurrentUser() user: AuthUser, @Body() dto: AddressDto) {
    return ok(await this.customers.addAddress(user.sub, dto), 'Address saved');
  }

  @Put('addresses/:addressId')
  async updateAddress(
    @CurrentUser() user: AuthUser,
    @Param('addressId') addressId: string,
    @Body() dto: UpdateAddressDto,
  ) {
    return ok(await this.customers.updateAddress(user.sub, addressId, dto), 'Address updated');
  }

  @Delete('addresses/:addressId')
  async deleteAddress(@CurrentUser() user: AuthUser, @Param('addressId') addressId: string) {
    await this.customers.deleteAddress(user.sub, addressId);
    return okMessage('Address removed');
  }

  // Children
  @Get('children')
  async listChildren(@CurrentUser() user: AuthUser) {
    return ok(await this.customers.listChildren(user.sub));
  }

  @Post('children')
  async addChild(@CurrentUser() user: AuthUser, @Body() dto: ChildDto) {
    return ok(await this.customers.addChild(user.sub, dto), 'Child added');
  }

  @Put('children/:childId')
  async updateChild(
    @CurrentUser() user: AuthUser,
    @Param('childId') childId: string,
    @Body() dto: UpdateChildDto,
  ) {
    return ok(await this.customers.updateChild(user.sub, childId, dto), 'Child updated');
  }

  @Delete('children/:childId')
  async deleteChild(@CurrentUser() user: AuthUser, @Param('childId') childId: string) {
    await this.customers.deleteChild(user.sub, childId);
    return okMessage('Child removed');
  }

  // Booking & orders
  @Post('bookings/estimate')
  @HttpCode(HttpStatus.OK)
  async estimate(@CurrentUser() user: AuthUser, @Body() dto: EstimateDto) {
    return ok(await this.customers.estimate(user.sub, dto));
  }

  @Post('orders')
  async createOrder(@CurrentUser() user: AuthUser, @Body() dto: CreateOrderDto) {
    return ok(await this.customers.createOrder(user.sub, dto), 'Order placed successfully');
  }

  @Post('orders/schedule-today')
  @HttpCode(HttpStatus.OK)
  async scheduleToday(@CurrentUser() user: AuthUser) {
    return ok(await this.customers.scheduleToday(user.sub), "Today's pickup scheduled");
  }

  @Get('orders')
  async listOrders(@CurrentUser() user: AuthUser, @Query() q: OrderStatusQuery) {
    return ok(await this.customers.listOrders(user.sub, q.status ?? 'all'));
  }

  @Get('orders/:orderId')
  async getOrder(@CurrentUser() user: AuthUser, @Param('orderId') orderId: string) {
    return ok(await this.customers.getOrder(user.sub, orderId));
  }

  @Post('orders/:orderId/cancel')
  @HttpCode(HttpStatus.OK)
  async cancelOrder(
    @CurrentUser() user: AuthUser,
    @Param('orderId') orderId: string,
    @Body() dto: CancelOrderDto,
  ) {
    await this.customers.cancelOrder(user.sub, orderId, dto.reason);
    return okMessage('Booking cancelled');
  }

  @Post('orders/:orderId/rate')
  @HttpCode(HttpStatus.OK)
  async rateOrder(
    @CurrentUser() user: AuthUser,
    @Param('orderId') orderId: string,
    @Body() dto: RateOrderDto,
  ) {
    await this.customers.rateOrder(user.sub, orderId, dto.rating, dto.comment);
    return okMessage('Rating submitted');
  }

  // Notifications
  @Post('fcm-token')
  @HttpCode(HttpStatus.OK)
  async registerFcm(@CurrentUser() user: AuthUser, @Body() dto: FcmTokenDto) {
    return ok(await this.notifications.registerToken('customer', user.sub, dto.fcmToken));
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
  imports: [MapsModule],
  controllers: [CustomerAuthController, CustomerController],
  providers: [CustomerService],
})
export class CustomerModule {}
