import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { appConfig } from '../config/app.config';
import { AuthUser, UserRole } from '../common/decorators/auth.decorators';
import { AppException } from '../common/exceptions/app.exception';
import { FirebaseService } from '../firebase/firebase.module';

interface TokenPayload {
  sub: string;
  role: UserRole;
  typ: 'access' | 'refresh';
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor() {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: appConfig.jwtSecret,
    });
  }

  validate(payload: TokenPayload): AuthUser {
    if (payload.typ !== 'access') {
      throw AppException.unauthorized('Invalid access token');
    }
    return { sub: payload.sub, role: payload.role };
  }
}

@Injectable()
export class TokenService {
  constructor(
    private readonly jwt: JwtService,
    private readonly firebase: FirebaseService,
  ) {}

  issuePair(sub: string, role: UserRole) {
    return {
      accessToken: this.jwt.sign(
        { sub, role, typ: 'access' },
        { expiresIn: appConfig.jwtAccessExpires as never },
      ),
      refreshToken: this.jwt.sign(
        { sub, role, typ: 'refresh' },
        { expiresIn: appConfig.jwtRefreshExpires as never },
      ),
    };
  }

  issueAccess(sub: string, role: UserRole): string {
    return this.jwt.sign(
      { sub, role, typ: 'access' },
      { expiresIn: appConfig.jwtAccessExpires as never },
    );
  }

  verifyRefresh(token: string, role: UserRole): string {
    try {
      const payload = this.jwt.verify<TokenPayload>(token);
      if (payload.typ !== 'refresh' || payload.role !== role) throw new Error();
      return payload.sub;
    } catch {
      throw AppException.unauthorized('Session expired. Please log in again.');
    }
  }

  verifyAccess(token: string, role: UserRole): AuthUser {
    try {
      const payload = this.jwt.verify<TokenPayload>(token);
      if (payload.typ !== 'access' || payload.role !== role) throw new Error();
      return { sub: payload.sub, role: payload.role };
    } catch {
      throw AppException.unauthorized('Please log in to continue');
    }
  }

  async firebaseToken(uid: string, role: UserRole): Promise<string | null> {
    if (!this.firebase.auth) return null;
    try {
      return await this.firebase.auth.createCustomToken(uid, { role });
    } catch {
      return null;
    }
  }
}
