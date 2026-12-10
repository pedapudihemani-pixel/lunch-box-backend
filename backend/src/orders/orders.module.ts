import { Global, Module } from '@nestjs/common';
import { OrdersRepository } from './orders.repository';
import { ChatController, ChatService } from './chat.controller';

@Global()
@Module({
  controllers: [ChatController],
  providers: [OrdersRepository, ChatService],
  exports: [OrdersRepository],
})
export class OrdersModule {}
