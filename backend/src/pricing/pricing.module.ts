import { Global, Injectable, Module } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SettingEntity } from '../database/entities';
import { Pricing } from '../common/types/domain.types';
import { nowIso } from '../common/helpers/date.helper';
import { round1 } from '../common/helpers/geo.helper';

const DEFAULT_PRICING: Omit<Pricing, 'updatedAt'> = {
  monthlyFarePerBox: 1800,
  officeMonthlyFarePerBox: 2000,
  includedKm: 5,
  perKmSurcharge: 120,
  partnerBasePerOrder: 110,
  partnerPerKm: 18,
  partnerPerBox: 10,
};

@Injectable()
export class PricingService {
  private cache: { value: Pricing; at: number } | null = null;

  constructor(
    @InjectRepository(SettingEntity)
    private readonly settings: Repository<SettingEntity>,
  ) {}

  async get(): Promise<Pricing> {
    if (this.cache && Date.now() - this.cache.at < 60_000) return this.cache.value;
    const row = await this.settings.findOne({ where: { key: 'pricing' } });
    const value: Pricing = {
      ...DEFAULT_PRICING,
      updatedAt: row?.updatedAt ?? null,
      ...((row?.value as Partial<Pricing>) || {}),
    };
    this.cache = { value, at: Date.now() };
    return value;
  }

  async update(patch: Partial<Omit<Pricing, 'updatedAt'>>): Promise<Pricing> {
    const current = await this.get();
    const updatedAt = nowIso();
    const { updatedAt: _u, ...rest } = current;
    const next = { ...rest, ...patch };
    await this.settings.save({ key: 'pricing', value: next, updatedAt });
    this.cache = null;
    return this.get();
  }

  async quote(distanceKm: number, boxCount: number, _dabbaType: string) {
    const p = await this.get();
    const baseFare = p.monthlyFarePerBox || 1800;
    const boxes = Math.max(1, boxCount);
    return {
      fare: baseFare,
      partnerEarnings: Math.round(
        p.partnerBasePerOrder + round1(distanceKm) * p.partnerPerKm + boxes * p.partnerPerBox,
      ),
      planType: 'Monthly Subscription',
      fareBreakdown: { baseFare, distanceSurcharge: 0, boxCount: boxes },
    };
  }
}

@Global()
@Module({
  providers: [PricingService],
  exports: [PricingService],
})
export class PricingModule {}
