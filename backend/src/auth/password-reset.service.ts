import { Injectable, Logger } from '@nestjs/common';
import type { User } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { randomInt } from 'crypto';
import type { AuthResponseDto } from '../shared';
import { PrismaService } from '../common/prisma.service';
import { clock } from '../common/clock';
import {
  AppException,
  badRequest,
  forbidden,
  notFound,
} from '../common/errors';
import { MailService } from '../mail/mail.service';
import { AuthService } from './auth.service';
import {
  BCRYPT_ROUNDS,
  RESET_CODE_BCRYPT_ROUNDS,
  RESET_CODE_MAX_ATTEMPTS,
  RESET_CODE_MAX_PER_HOUR,
  RESET_CODE_TTL_MINUTES,
} from './auth.constants';
import type { PasswordResetConfirmBody } from './auth.dto';
import { passwordResetMail } from './password-reset.mail';

const invalidCode = () =>
  badRequest('RESET_CODE_INVALID', 'Invalid or expired reset code');

/**
 * "Forgot password": a 6-digit code goes to the account's e-mail (only its bcrypt hash is stored), the user
 * types it in the app with a new password. Success revokes every session and signs the user in.
 */
@Injectable()
export class PasswordResetService {
  private readonly log = new Logger('PasswordResetService');

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly auth: AuthService,
  ) {}

  /** Public endpoint: never reveals whether the account exists; at most RESET_CODE_MAX_PER_HOUR codes per hour. */
  async request(rawEmail: string): Promise<void> {
    const email = rawEmail.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || user.deletedAt || user.bannedAt) return;
    const recent = await this.prisma.passwordResetCode.count({
      where: {
        userId: user.id,
        createdAt: { gte: new Date(clock.now().getTime() - 3_600_000) },
      },
    });
    if (recent >= RESET_CODE_MAX_PER_HOUR) {
      this.log.warn(`Password reset limit reached for user ${user.id}`);
      return;
    }
    // not awaited: same response time whether or not the account exists
    this.sendCode(user).catch((e) =>
      this.log.error(
        `Password reset mail for ${user.id} failed: ${(e as Error).message}`,
      ),
    );
  }

  /** Admin panel: sends a code to the user's address (no hourly limit). Returns the address. */
  async sendForUser(userId: string): Promise<string> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.deletedAt)
      throw notFound('USER_NOT_FOUND', 'User not found');
    if (!(await this.sendCode(user)))
      throw new AppException(
        502,
        'MAIL_FAILED',
        'The e-mail could not be sent',
      );
    return user.email;
  }

  async confirm(body: PasswordResetConfirmBody): Promise<AuthResponseDto> {
    const email = body.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || user.deletedAt) throw invalidCode();
    const now = clock.now();
    const row = await this.prisma.passwordResetCode.findFirst({
      where: { userId: user.id, usedAt: null, expiresAt: { gt: now } },
      orderBy: { createdAt: 'desc' },
    });
    if (!row || row.attempts >= RESET_CODE_MAX_ATTEMPTS) throw invalidCode();
    if (!(await bcrypt.compare(body.code.trim(), row.codeHash))) {
      await this.prisma.passwordResetCode.update({
        where: { id: row.id },
        data: { attempts: { increment: 1 } },
      });
      throw invalidCode();
    }
    if (user.bannedAt) throw forbidden('ACCOUNT_BANNED', 'Account is blocked');
    // single use, also under two parallel confirms
    const { count } = await this.prisma.passwordResetCode.updateMany({
      where: { id: row.id, usedAt: null },
      data: { usedAt: now },
    });
    if (count !== 1) throw invalidCode();
    const passwordHash = await bcrypt.hash(body.newPassword, BCRYPT_ROUNDS);
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        data: { passwordHash },
      }),
      this.prisma.refreshToken.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: now },
      }),
    ]);
    return this.auth.issue(user.id);
  }

  /** New code invalidates older unused ones. Returns whether the mail went out. */
  private async sendCode(user: User): Promise<boolean> {
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const now = clock.now();
    await this.prisma.passwordResetCode.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: now },
    });
    await this.prisma.passwordResetCode.create({
      data: {
        userId: user.id,
        codeHash: await bcrypt.hash(code, RESET_CODE_BCRYPT_ROUNDS),
        expiresAt: new Date(now.getTime() + RESET_CODE_TTL_MINUTES * 60_000),
        createdAt: now,
      },
    });
    return this.mail.send(passwordResetMail(user.email, user.username, code));
  }
}
