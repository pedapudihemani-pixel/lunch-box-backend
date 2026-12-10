import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { appConfig } from '../config/app.config';
import { JwtStrategy, TokenService } from './token.service';
import { OtpService } from './otp.service';

@Global()
@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      useFactory: () => ({ secret: appConfig.jwtSecret }),
    }),
  ],
  providers: [JwtStrategy, TokenService, OtpService],
  exports: [TokenService, OtpService],
})
export class AuthModule {}
