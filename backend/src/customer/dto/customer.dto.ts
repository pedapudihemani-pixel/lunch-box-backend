import { Transform, Type } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsInt,
  IsLatitude,
  IsLongitude,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  ADDRESS_TAGS,
  COLLECTION_POINTS,
  PAYMENT_METHODS,
} from '../../common/types/domain.types';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class UpdateCustomerProfileDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Name cannot be empty' })
  @MaxLength(80)
  userName?: string;

  @IsOptional()
  @Transform(trim)
  @ValidateIf((_, v) => v !== '')
  @IsEmail({}, { message: 'Enter a valid email address' })
  email?: string;
}

export class AddressDto {
  @IsIn(ADDRESS_TAGS as unknown as string[], { message: `tag must be one of ${ADDRESS_TAGS.join(', ')}` })
  tag: string;

  @Transform(trim) @IsString() @IsNotEmpty({ message: 'Address name is required' }) @MaxLength(120)
  label: string;

  @IsOptional() @Transform(trim) @IsString() @MaxLength(160)
  secondaryInfo?: string;

  @Transform(trim) @IsString() @IsNotEmpty({ message: 'Area is required' }) @MaxLength(240)
  area: string;

  @IsOptional() @Transform(trim) @IsString() @MaxLength(160)
  landmark?: string;

  @IsOptional() @Transform(trim) @ValidateIf((_, v) => v !== '') @IsString() @MaxLength(6)
  pincode?: string;

  @Type(() => Number) @IsLatitude({ message: 'Invalid latitude' })
  lat: number;

  @Type(() => Number) @IsLongitude({ message: 'Invalid longitude' })
  lng: number;
}

export class UpdateAddressDto {
  @IsOptional() @IsIn(ADDRESS_TAGS as unknown as string[]) tag?: string;
  @IsOptional() @Transform(trim) @IsString() @IsNotEmpty() @MaxLength(120) label?: string;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(160) secondaryInfo?: string;
  @IsOptional() @Transform(trim) @IsString() @IsNotEmpty() @MaxLength(240) area?: string;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(160) landmark?: string;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(6) pincode?: string;
  @IsOptional() @Type(() => Number) @IsLatitude() lat?: number;
  @IsOptional() @Type(() => Number) @IsLongitude() lng?: number;
}

export class ChildDto {
  @Transform(trim) @IsString() @IsNotEmpty({ message: 'Child name is required' }) @MaxLength(80)
  name: string;

  @Transform(trim) @IsString() @IsNotEmpty({ message: 'Class is required' }) @MaxLength(20)
  className: string;

  @IsOptional() @Transform(trim) @IsString() @MaxLength(10)
  section?: string;

  @Transform(trim) @IsString() @IsNotEmpty({ message: 'School name is required' }) @MaxLength(120)
  schoolName: string;

  @IsOptional() @IsString()
  schoolAddressId?: string;
}

export class UpdateChildDto {
  @IsOptional() @Transform(trim) @IsString() @IsNotEmpty() @MaxLength(80) name?: string;
  @IsOptional() @Transform(trim) @IsString() @IsNotEmpty() @MaxLength(20) className?: string;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(10) section?: string;
  @IsOptional() @Transform(trim) @IsString() @IsNotEmpty() @MaxLength(120) schoolName?: string;
  @IsOptional() @IsString() schoolAddressId?: string;
}

export class EstimateDto {
  @Type(() => Number) @IsLatitude() pickupLat: number;
  @Type(() => Number) @IsLongitude() pickupLng: number;
  @Type(() => Number) @IsLatitude() dropLat: number;
  @Type(() => Number) @IsLongitude() dropLng: number;

  @Type(() => Number) @IsInt() @Min(1) @Max(50)
  boxCount: number;

  @IsOptional() @IsString() @MaxLength(60)
  dabbaType?: string;
}

export class OrderAddressDto {
  @Transform(trim) @IsString() @IsNotEmpty({ message: 'Address label is required' }) @MaxLength(120)
  label: string;

  @Transform(trim) @IsString() @IsNotEmpty({ message: 'Address area is required' }) @MaxLength(240)
  area: string;

  @IsOptional() @Transform(trim) @IsString() @MaxLength(160)
  landmark?: string;

  @Type(() => Number) @IsLatitude() lat: number;
  @Type(() => Number) @IsLongitude() lng: number;
}

export class CreateOrderDto {
  @ValidateNested() @Type(() => OrderAddressDto)
  pickupAddress: OrderAddressDto;

  @ValidateNested() @Type(() => OrderAddressDto)
  dropAddress: OrderAddressDto;

  @Transform(trim) @IsString() @IsNotEmpty() @MaxLength(60)
  dabbaType: string;

  @IsOptional() @Type(() => Number) @IsNumber() @Min(0.1) @Max(50)
  weightKg?: number;

  @Type(() => Number) @IsInt() @Min(1) @Max(50)
  boxCount: number;

  @IsOptional() @IsString()
  childId?: string;

  @IsOptional() @Transform(trim) @IsString() @MaxLength(80)
  recipientName?: string;

  @IsOptional() @Transform(trim) @IsString() @MaxLength(20)
  recipientPhone?: string;

  @IsOptional() @Transform(trim) @IsString() @MaxLength(200)
  classroomNote?: string;

  @IsOptional() @IsIn(ADDRESS_TAGS as unknown as string[])
  dropTag?: string;

  @IsOptional() @Transform(trim) @IsString() @MaxLength(40)
  timeSlot?: string;

  @IsIn(PAYMENT_METHODS as unknown as string[], { message: `paymentMethod must be one of ${PAYMENT_METHODS.join(', ')}` })
  paymentMethod: string;

  @IsIn(COLLECTION_POINTS as unknown as string[], { message: 'paymentCollectionPoint must be Pickup or Drop' })
  paymentCollectionPoint: string;
}

export class CancelOrderDto {
  @Transform(trim) @IsString() @IsNotEmpty({ message: 'Please tell us why you are cancelling' }) @MaxLength(300)
  reason: string;
}

export class RateOrderDto {
  @Type(() => Number) @IsInt() @Min(1) @Max(5)
  rating: number;

  @IsOptional() @Transform(trim) @IsString() @MaxLength(500)
  comment?: string;
}

export class OrderStatusQuery {
  @IsOptional() @IsIn(['all', 'active', 'completed', 'cancelled'])
  status?: 'all' | 'active' | 'completed' | 'cancelled';
}
