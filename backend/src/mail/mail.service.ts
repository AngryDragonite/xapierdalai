import { Injectable, Logger } from '@nestjs/common';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export const BREVO_SEND_URL = 'https://api.brevo.com/v3/smtp/email';
const SEND_TIMEOUT_MS = 10_000;

/**
 * Transactional e-mail through the Brevo HTTP API. Enabled when BREVO_API_KEY and MAIL_FROM_EMAIL are set
 * (the sender address must be verified in Brevo); otherwise the message is only logged – handy in development,
 * the reset code shows up in the backend console.
 */
@Injectable()
export class MailService {
  private readonly log = new Logger('MailService');

  isConfigured(): boolean {
    return !!process.env.BREVO_API_KEY && !!process.env.MAIL_FROM_EMAIL;
  }

  /** Never throws. Returns true when Brevo accepted the message (or it was logged in dev mode). */
  async send(msg: MailMessage): Promise<boolean> {
    if (!this.isConfigured()) {
      this.log.warn(
        `[mail:log-only] BREVO_API_KEY / MAIL_FROM_EMAIL not set. To: ${msg.to} | ${msg.subject}\n${msg.text}`,
      );
      return true;
    }
    try {
      const res = await fetch(BREVO_SEND_URL, {
        method: 'POST',
        headers: {
          'api-key': process.env.BREVO_API_KEY as string,
          'content-type': 'application/json',
          accept: 'application/json',
        },
        body: JSON.stringify({
          sender: {
            email: process.env.MAIL_FROM_EMAIL,
            name: process.env.MAIL_FROM_NAME || 'XapierdalAI',
          },
          to: [{ email: msg.to }],
          subject: msg.subject,
          textContent: msg.text,
          ...(msg.html ? { htmlContent: msg.html } : {}),
        }),
        signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
      });
      if (!res.ok) {
        this.log.error(
          `Brevo rejected mail to ${msg.to}: HTTP ${res.status} ${await res.text().catch(() => '')}`,
        );
        return false;
      }
      return true;
    } catch (e) {
      this.log.error(`Mail to ${msg.to} failed: ${(e as Error).message}`);
      return false;
    }
  }
}
