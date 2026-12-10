import { Global, Injectable, Module } from '@nestjs/common';
import { Observable, Subject } from 'rxjs';

export type AdminEventType =
  | 'order.created'
  | 'order.updated'
  | 'order.message'
  | 'partner.location'
  | 'partner.updated'
  | 'payout.requested'
  | 'admin.notification';

export interface AdminEvent {
  type: AdminEventType;
  data: unknown;
}

/** In-process event bus that feeds the admin panel Server-Sent Events stream. */
@Injectable()
export class RealtimeService {
  private readonly events$ = new Subject<AdminEvent>();

  emit(type: AdminEventType, data: unknown): void {
    this.events$.next({ type, data });
  }

  stream(): Observable<AdminEvent> {
    return this.events$.asObservable();
  }
}

@Global()
@Module({
  providers: [RealtimeService],
  exports: [RealtimeService],
})
export class RealtimeModule {}
