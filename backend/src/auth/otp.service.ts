import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { createHmac } from 'crypto';
import { appConfig } from '../config/app.config';
import { AppException } from '../common/exceptions/app.exception';
import { phoneKey } from '../common/helpers/phone.helper';
import { OtpEntity } from '../database/entities';

const MAX_ATTEMPTS = 5;

interface OtpProvider {
  send(phone: string): Promise<string>;
}

class StaticOtpProvider implements OtpProvider {
  async send(): Promise<string> {
    return appConfig.otpStaticCode;
  }
}

@Injectable()
export class OtpService {
  private readonly logger = new Logger('OtpService');
  private readonly provider: OtpProvider;

  constructor(
    @InjectRepository(OtpEntity)
    private readonly otps: Repository<OtpEntity>,
  ) {
    const name = appConfig.otpProvider;
    if (name !== 'static') {
      throw new Error(`OTP_PROVIDER "${name}" is not implemented yet. Use "static".`);
    }
    this.provider = new StaticOtpProvider();
  }

  private key(role: string, phone: string) {
    return `${role}_${phoneKey(phone)}`;
  }

  private hash(code: string): string {
    return createHmac('sha256', appConfig.jwtSecret).update(code).digest('hex');
  }

  async send(role: 'customer' | 'partner', phone: string) {
    const code = await this.provider.send(phone);
    const expiresInSeconds = appConfig.otpExpirySeconds;
    await this.otps.save({
      key: this.key(role, phone),
      codeHash: this.hash(code),
      attempts: 0,
      expiresAtMs: Date.now() + expiresInSeconds * 1000,
      sentAt: new Date().toISOString(),
    });
    this.logger.log(`OTP issued for ${role} ${phone}`);
    return { phone, expiresInSeconds };
  }

  async verify(role: 'customer' | 'partner', phone: string, code: string) {
    const key = this.key(role, phone);
    const record = await this.otps.findOne({ where: { key } });
    if (!record) {
      throw new AppException('Please request an OTP first', 'OTP_NOT_REQUESTED');
    }
    if (Number(record.expiresAtMs) < Date.now()) {
      await this.otps.delete({ key });
      throw new AppException('OTP expired. Please request a new one.', 'OTP_EXPIRED');
    }
    if (record.attempts >= MAX_ATTEMPTS) {
      await this.otps.delete({ key });
      throw new AppException(
        'Too many wrong attempts. Please request a new OTP.',
        'OTP_ATTEMPTS_EXCEEDED',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    if (record.codeHash !== this.hash(String(code).trim())) {
      const attempts = record.attempts + 1;
      await this.otps.update({ key }, { attempts });
      const left = MAX_ATTEMPTS - attempts;
      throw new AppException(
        left > 0 ? `Invalid OTP. ${left} attempt${left === 1 ? '' : 's'} left.` : 'Invalid OTP.',
        'INVALID_OTP',
      );
    }
    await this.otps.delete({ key });
  }
}
