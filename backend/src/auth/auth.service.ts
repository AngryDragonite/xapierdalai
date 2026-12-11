import { Injectable, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'crypto';
import { MIN_REGISTRATION_AGE, type AuthResponseDto } from '../shared';
import { PrismaService } from '../common/prisma.service';
import { clock } from '../common/clock';
import { badRequest, conflict, forbidden, unauthorized } from '../common/errors';
import { isUniqueViolation } from '../common/prisma-errors';
import { jwtAccessSecret, type AccessTokenPayload } from '../common/jwt-auth.guard';
import { UsersService } from '../users/users.service';
import { ACCESS_TOKEN_TTL_SECONDS, BCRYPT_ROUNDS, PROVISIONAL_REFRESH_TOKEN_TTL_DAYS } from './auth.constants';
import { LoginBody, RegisterBody } from './auth.dto';

export const hashRefreshToken = (token: string) => createHash('sha256').update(token).digest('hex');

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly users: UsersService,
  ) {}

  async register(body: RegisterBody): Promise<AuthResponseDto> {
    if (body.age < MIN_REGISTRATION_AGE) throw badRequest('AGE_TOO_LOW', `You must be at least ${MIN_REGISTRATION_AGE} years old`);
    const email = body.email.trim().toLowerCase();
    const existing = await this.prisma.user.findFirst({ where: { OR: [{ email }, { username: body.username }] } });
    if (existing) {
      throw existing.email === email
        ? conflict('EMAIL_TAKEN', 'Email is already registered')
        : conflict('USERNAME_TAKEN', 'Username is already taken');
    }
    const passwordHash = await bcrypt.hash(body.password, BCRYPT_ROUNDS);
    let userId: string;
    try {
      userId = await this.prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: { email, username: body.username, passwordHash, declaredAge: body.age, declaredAgeAt: clock.now(), gender: body.gender },
        });
        // defaults (personality, roast level, …) come from the schema – TODO(spec §4/§8) provisional
        await tx.userSettings.create({ data: { userId: user.id, ...(body.timezone ? { timezone: body.timezone } : {}) } });
        await tx.userStats.create({ data: { userId: user.id } });
        return user.id;
      });
    } catch (e) {
      if (isUniqueViolation(e)) throw conflict('CONFLICT', 'Email or username already taken');
      throw e;
    }
    return this.issue(userId);
  }

  async login(body: LoginBody): Promise<AuthResponseDto> {
    const email = body.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    const ok = user && !user.deletedAt && (await bcrypt.compare(body.password, user.passwordHash));
    if (!user || !ok) throw unauthorized('INVALID_CREDENTIALS', 'Invalid email or password');
    if (user.bannedAt) throw forbidden('ACCOUNT_BANNED', 'Account is blocked');
    return this.issue(user.id);
  }

  /** Rotation: every refresh token is single-use. Reusing a revoked token revokes the whole token family of the user. */
  async refresh(refreshToken: string): Promise<AuthResponseDto> {
    const now = clock.now();
    const row = await this.prisma.refreshToken.findUnique({ where: { tokenHash: hashRefreshToken(refreshToken) } });
    if (!row) throw unauthorized('INVALID_REFRESH_TOKEN', 'Invalid refresh token');
    if (row.revokedAt) {
      this.logger.warn(`Refresh token reuse detected for user ${row.userId} – revoking all sessions`);
      await this.prisma.refreshToken.updateMany({ where: { userId: row.userId, revokedAt: null }, data: { revokedAt: now } });
      throw unauthorized('INVALID_REFRESH_TOKEN', 'Refresh token already used');
    }
    if (row.expiresAt <= now) throw unauthorized('REFRESH_TOKEN_EXPIRED', 'Refresh token expired');
    const user = await this.prisma.user.findUnique({ where: { id: row.userId } });
    if (!user || user.deletedAt) throw unauthorized('INVALID_REFRESH_TOKEN', 'Account no longer exists');
    if (user.bannedAt) throw forbidden('ACCOUNT_BANNED', 'Account is blocked');
    const { count } = await this.prisma.refreshToken.updateMany({ where: { id: row.id, revokedAt: null }, data: { revokedAt: now } });
    if (count !== 1) throw unauthorized('INVALID_REFRESH_TOKEN', 'Refresh token already used');
    return this.issue(row.userId);
  }

  async logout(userId: string, refreshToken: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash: hashRefreshToken(refreshToken), userId, revokedAt: null },
      data: { revokedAt: clock.now() },
    });
  }

  /** New access + refresh token pair (also used after a password reset). */
  async issue(userId: string): Promise<AuthResponseDto> {
    const payload: AccessTokenPayload = { sub: userId, typ: 'access' };
    const accessToken = await this.jwt.signAsync(payload, { secret: jwtAccessSecret(), expiresIn: ACCESS_TOKEN_TTL_SECONDS });
    const refreshToken = randomBytes(48).toString('base64url');
    await this.prisma.refreshToken.create({
      data: {
        userId,
        tokenHash: hashRefreshToken(refreshToken),
        expiresAt: new Date(clock.now().getTime() + PROVISIONAL_REFRESH_TOKEN_TTL_DAYS * 86_400_000),
      },
    });
    return { accessToken, refreshToken, user: await this.users.getMe(userId) };
  }
}
