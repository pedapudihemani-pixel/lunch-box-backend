import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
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
import { UPI_REGEX } from '../../partner/dto/partner.dto';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const STATUSES = ['all', 'pending', 'confirmed', 'assigned', 'arriving_pickup', 'in_transit', 'delivered', 'cancelled'];

export class AdminLoginDto {
  @Transform(trim) @IsEmail({}, { message: 'Enter a valid email address' })
  email: string;

  @IsString() @IsNotEmpty({ message: 'Password is required' })
  password: string;
}

export class AdminOrdersQuery {
  @IsOptional() @IsIn(STATUSES) status?: string;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(80) search?: string;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date must be YYYY-MM-DD' }) date?: string;
}

export class AssignOrdersDto {
  @IsArray() @ArrayMinSize(1, { message: 'Select at least one order' }) @ArrayMaxSize(50)
  @IsString({ each: true })
  orderIds: string[];

  @IsString() @IsNotEmpty({ message: 'Choose a delivery partner' })
  partnerId: string;
}

export class AdminCancelDto {
  @Transform(trim) @IsString() @IsNotEmpty({ message: 'Cancellation reason is required' }) @MaxLength(300)
  reason: string;
}

export class SearchQuery {
  @IsOptional() @Transform(trim) @IsString() @MaxLength(80) search?: string;
}

export class PartnersQuery extends SearchQuery {
  @IsOptional() @IsIn(['all', 'on_duty', 'off_duty', 'inactive']) availability?: string;
}

export class CreatePartnerDto {
  @Transform(trim) @IsString() @IsNotEmpty({ message: 'Partner name is required' }) @MaxLength(80)
  partnerName: string;

  @Transform(trim) @IsString() @IsNotEmpty({ message: 'Phone number is required' })
  phone: string;

  @IsOptional() @Transform(trim) @ValidateIf((_, v) => v !== '') @IsEmail({}, { message: 'Enter a valid email address' })
  email?: string;

  @Transform(trim) @IsString() @IsNotEmpty({ message: 'Zone is required' }) @MaxLength(60)
  zone: string;

  @IsIn(['Scooter', 'Bike', 'EV Scooter', 'Bicycle'], { message: 'Choose a valid vehicle type' })
  vehicleType: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.replace(/\s+/g, '').toUpperCase() : value))
  @Matches(/^[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{1,4}$/, { message: 'Enter a valid vehicle number (e.g. AP39K4821)' })
  vehicleNumber: string;

  @IsOptional() @Transform(trim) @ValidateIf((_, v) => v !== '') @Matches(UPI_REGEX, { message: 'Enter a valid UPI ID' })
  upiId?: string;
}

export class UpdatePartnerDto {
  @IsOptional() @Transform(trim) @IsString() @IsNotEmpty() @MaxLength(80) partnerName?: string;
  @IsOptional() @Transform(trim) @IsString() @IsNotEmpty() phone?: string;
  @IsOptional() @Transform(trim) @ValidateIf((_, v) => v !== '') @IsEmail() email?: string;
  @IsOptional() @Transform(trim) @IsString() @IsNotEmpty() @MaxLength(60) zone?: string;
  @IsOptional() @IsIn(['Scooter', 'Bike', 'EV Scooter', 'Bicycle']) vehicleType?: string;
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.replace(/\s+/g, '').toUpperCase() : value))
  @Matches(/^[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{1,4}$/, { message: 'Enter a valid vehicle number (e.g. AP39K4821)' })
  vehicleNumber?: string;
  @IsOptional() @Transform(trim) @ValidateIf((_, v) => v !== '') @Matches(UPI_REGEX, { message: 'Enter a valid UPI ID' }) upiId?: string;
}

export class PartnerStatusDto {
  @IsBoolean() isActive: boolean;
}

export class PayoutsQuery {
  @IsOptional() @IsIn(['all', 'processing', 'credited', 'failed']) status?: string;
}

export class UpdatePayoutDto {
  @IsIn(['credited', 'failed']) status: 'credited' | 'failed';
  @IsOptional() @Transform(trim) @IsString() @MaxLength(80) referenceId?: string;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(300) note?: string;
}

export class ZoneDto {
  @Transform(trim) @IsString() @IsNotEmpty({ message: 'Zone name is required' }) @MaxLength(60) name: string;
  @Type(() => Number) @IsLatitude() lat: number;
  @Type(() => Number) @IsLongitude() lng: number;
  @Type(() => Number) @IsInt() @Min(100) @Max(10000) radiusMeters: number;
}

export class UpdateZoneDto {
  @IsOptional() @Transform(trim) @IsString() @IsNotEmpty() @MaxLength(60) name?: string;
  @IsOptional() @Type(() => Number) @IsLatitude() lat?: number;
  @IsOptional() @Type(() => Number) @IsLongitude() lng?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(100) @Max(10000) radiusMeters?: number;
}

export class PricingDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) monthlyFarePerBox?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) officeMonthlyFarePerBox?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) includedKm?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) perKmSurcharge?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) partnerBasePerOrder?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) partnerPerKm?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) partnerPerBox?: number;
}

export class BroadcastDto {
  @IsIn(['customers', 'partners', 'all']) target: 'customers' | 'partners' | 'all';
  @Transform(trim) @IsString() @IsNotEmpty({ message: 'Title is required' }) @MaxLength(80) title: string;
  @Transform(trim) @IsString() @IsNotEmpty({ message: 'Message is required' }) @MaxLength(300) subtitle: string;
}
