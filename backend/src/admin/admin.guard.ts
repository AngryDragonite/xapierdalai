import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import type { AuthUser } from '../common/auth.decorators';
import { forbidden, unauthorized } from '../common/errors';

/**
 * Runs after the global JwtAuthGuard: the caller must be an active (not banned / deleted) ADMIN.
 * The role is read from the database on every request, so revoking it takes effect immediately.
 */
@Injectable()
export class AdminGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<{ user?: AuthUser }>();
    if (!req.user?.userId) throw unauthorized('UNAUTHORIZED', 'Missing bearer token');
    const u = await this.prisma.user.findUnique({ where: { id: req.user.userId }, select: { role: true, bannedAt: true, deletedAt: true } });
    if (!u || u.deletedAt || u.bannedAt || u.role !== 'ADMIN') throw forbidden('ADMIN_ONLY', 'Admin role required');
    return true;
  }
}
