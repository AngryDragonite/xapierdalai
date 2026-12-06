import { Injectable, Logger } from '@nestjs/common';
import { readFileSync } from 'node:fs';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getMessaging, type Messaging } from 'firebase-admin/messaging';
import { PrismaService } from '../common/prisma.service';

const INVALID_TOKEN_CODES = new Set(['messaging/registration-token-not-registered', 'messaging/invalid-registration-token', 'messaging/invalid-argument']);

/**
 * FCM delivery. Enabled only when FIREBASE_SERVICE_ACCOUNT_PATH points to a service-account JSON;
 * otherwise pushes are only logged. TODO(spec §2): production FCM config / iOS (APNs).
 */
@Injectable()
export class PushService {
  private readonly log = new Logger('PushService');
  private messaging: Messaging | null | undefined;

  constructor(private readonly prisma: PrismaService) {}

  private getMessagingClient(): Messaging | null {
    if (this.messaging !== undefined) return this.messaging;
    const path = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;
    if (!path) {
      this.log.warn('FIREBASE_SERVICE_ACCOUNT_PATH not set – push notifications are logged only');
      this.messaging = null;
      return null;
    }
    try {
      const app = getApps()[0] ?? initializeApp({ credential: cert(JSON.parse(readFileSync(path, 'utf8'))) });
      this.messaging = getMessaging(app);
    } catch (e) {
      this.log.error(`Firebase init failed: ${(e as Error).message} – push disabled`);
      this.messaging = null;
    }
    return this.messaging;
  }

  /** Never throws. Returns number of devices that accepted the message. */
  async sendToUser(userId: string, title: string, body: string, data: Record<string, string> = {}): Promise<number> {
    try {
      const tokens = await this.prisma.deviceToken.findMany({ where: { userId }, select: { token: true } });
      if (!tokens.length) return 0;
      const messaging = this.getMessagingClient();
      if (!messaging) {
        this.log.log(`[push:log-only] user=${userId} title="${title}" body="${body}"`);
        return 0;
      }
      const list = tokens.map((t) => t.token);
      const res = await messaging.sendEachForMulticast({
        tokens: list,
        notification: { title, body },
        data,
        android: { priority: 'high' },
      });
      const invalid = res.responses.map((r, i) => (!r.success && r.error && INVALID_TOKEN_CODES.has(r.error.code) ? list[i] : null)).filter((t): t is string => !!t);
      if (invalid.length) await this.prisma.deviceToken.deleteMany({ where: { token: { in: invalid } } });
      return res.successCount;
    } catch (e) {
      this.log.error(`push failed for ${userId}: ${(e as Error).message}`);
      return 0;
    }
  }
}
