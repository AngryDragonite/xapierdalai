import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { IS_PUBLIC_KEY, AuthUser } from './auth.decorators';
import { unauthorized } from './errors';

export interface AccessTokenPayload {
  sub: string;
  typ: 'access';
}

export function jwtAccessSecret(): string {
  const s = process.env.JWT_SECRET;
  if (!s) throw new Error('JWT_SECRET is not configured');
  return s;
}

/** Global guard (registered as APP_GUARD in AuthModule). Every HTTP route needs a Bearer access token unless @Public(). */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    if (ctx.getType() !== 'http') return true;
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [ctx.getHandler(), ctx.getClass()]);
    if (isPublic) return true;

    const req = ctx.switchToHttp().getRequest<{ headers: Record<string, string | undefined>; user?: AuthUser }>();
    const header = req.headers['authorization'];
    if (!header || !header.startsWith('Bearer ')) throw unauthorized('UNAUTHORIZED', 'Missing bearer token');
    const token = header.slice(7).trim();
    let payload: AccessTokenPayload;
    try {
      payload = await this.jwt.verifyAsync<AccessTokenPayload>(token, { secret: jwtAccessSecret() });
    } catch {
      throw unauthorized('UNAUTHORIZED', 'Invalid or expired access token');
    }
    if (payload.typ !== 'access' || typeof payload.sub !== 'string') throw unauthorized('UNAUTHORIZED', 'Invalid access token');
    req.user = { userId: payload.sub };
    return true;
  }
}
