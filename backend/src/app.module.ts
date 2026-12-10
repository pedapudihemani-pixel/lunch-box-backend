import { Module } from '@nestjs/common';
import { DatabaseModule } from './database/database.module';
import { FirebaseModule } from './firebase/firebase.module';
import { RealtimeModule } from './realtime/realtime.module';
import { AuthModule } from './auth/auth.module';
import { NotificationsModule } from './notifications/notifications.module';
import { StorageModule } from './storage/storage.module';
import { PricingModule } from './pricing/pricing.module';
import { MapsModule } from './maps/maps.module';
import { OrdersModule } from './orders/orders.module';
import { CustomerModule } from './customer/customer.module';
import { PartnerModule } from './partner/partner.module';
import { AdminModule } from './admin/admin.module';

@Module({
  imports: [
    DatabaseModule,
    FirebaseModule,
    RealtimeModule,
    AuthModule,
    NotificationsModule,
    StorageModule,
    PricingModule,
    MapsModule,
    OrdersModule,
    CustomerModule,
    PartnerModule,
    AdminModule,
  ],
})
export class AppModule {}
