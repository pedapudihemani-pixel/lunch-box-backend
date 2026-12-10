import { ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { AppException } from '../exceptions/app.exception';
import { AuthUser, ROLES_KEY, UserRole } from '../decorators/auth.decorators';

/** Validates the Bearer access token and (optionally) the caller's role. */
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private readonly reflector: Reflector) {
    super();
  }

  handleRequest<TUser = AuthUser>(
    err: unknown,
    user: TUser,
    info: { name?: string } | undefined,
    context: ExecutionContext,
  ): TUser {
    if (err || !user) {
      if (info?.name === 'TokenExpiredError') {
        throw AppException.unauthorized('Session expired. Please refresh your token.', 'TOKEN_EXPIRED');
      }
      throw AppException.unauthorized('Please log in to continue');
    }
    const roles = this.reflector.getAllAndOverride<UserRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (roles?.length && !roles.includes((user as unknown as AuthUser).role)) {
      throw AppException.forbidden('You do not have access to this resource');
    }
    return user;
  }
}
