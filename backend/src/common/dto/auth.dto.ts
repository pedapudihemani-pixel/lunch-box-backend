import { IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class SendOtpDto {
  @IsString()
  @IsNotEmpty({ message: 'Phone number is required' })
  phone: string;
}

export class VerifyOtpDto {
  @IsString()
  @IsNotEmpty({ message: 'Phone number is required' })
  phone: string;

  @IsString()
  @IsNotEmpty({ message: 'OTP is required' })
  @MaxLength(8)
  otp: string;

  @IsOptional()
  @IsString()
  fcmToken?: string;
}

export class RefreshTokenDto {
  @IsString()
  @IsNotEmpty({ message: 'refreshToken is required' })
  refreshToken: string;
}

export class LogoutDto {
  @IsOptional()
  @IsString()
  fcmToken?: string;
}

export class FcmTokenDto {
  @IsString()
  @IsNotEmpty({ message: 'fcmToken is required' })
  fcmToken: string;

  @IsOptional()
  @IsIn(['android', 'ios', 'web'])
  platform?: string;
}
