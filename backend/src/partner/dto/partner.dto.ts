import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsLatitude,
  IsLongitude,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { HANDOVER_OPTIONS } from '../../common/types/domain.types';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
export const UPI_REGEX = /^[\w.\-]{2,256}@[a-zA-Z]{2,64}$/;

export class UpdatePartnerProfileDto {
  @IsOptional() @Transform(trim) @IsString() @IsNotEmpty({ message: 'Name cannot be empty' }) @MaxLength(80)
  partnerName?: string;

  @IsOptional() @Transform(trim) @ValidateIf((_, v) => v !== '') @IsEmail({}, { message: 'Enter a valid email address' })
  email?: string;

  @IsOptional() @Transform(trim) @ValidateIf((_, v) => v !== '') @Matches(UPI_REGEX, { message: 'Enter a valid UPI ID (e.g. name@oksbi)' })
  upiId?: string;
}

export class DutyStatusDto {
  @IsBoolean()
  isOnDuty: boolean;

  @IsOptional() @Type(() => Number) @IsLatitude() lat?: number;
  @IsOptional() @Type(() => Number) @IsLongitude() lng?: number;
}

export class LocationPingDto {
  @IsOptional() @IsString()
  orderId?: string;

  @Type(() => Number) @IsLatitude() lat: number;
  @Type(() => Number) @IsLongitude() lng: number;

  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(600)
  etaMinutes?: number;

  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(500)
  remainingKm?: number;
}

export class VerifyPickupDto {
  @Transform(trim) @IsString() @IsNotEmpty({ message: 'Pickup OTP is required' }) @MaxLength(6)
  otp: string;

  @Type(() => Number) @IsInt({ message: 'Box count must be a number' }) @Min(1)
  boxCount: number;
}

export class CompleteDeliveryDto {
  @IsOptional() @Transform(trim) @IsString() @MaxLength(6)
  otp?: string;

  @IsIn(HANDOVER_OPTIONS as unknown as string[], {
    message: `handedOverTo must be one of: ${HANDOVER_OPTIONS.join(', ')}`,
  })
  handedOverTo: (typeof HANDOVER_OPTIONS)[number];

  @IsOptional() @Type(() => Number) @IsLatitude() lat?: number;
  @IsOptional() @Type(() => Number) @IsLongitude() lng?: number;
}

export class HistoryQuery {
  @IsOptional() @IsIn(['completed', 'payouts'])
  type?: 'completed' | 'payouts';
}

export class EarningsQuery {
  @IsOptional() @IsIn(['today', 'week', 'month'])
  period?: 'today' | 'week' | 'month';
}

export class WithdrawDto {
  @Type(() => Number) @IsInt({ message: 'Amount must be a whole number of rupees' }) @Min(1)
  amount: number;

  @Transform(trim) @Matches(UPI_REGEX, { message: 'Enter a valid UPI ID (e.g. name@oksbi)' })
  upiId: string;
}
