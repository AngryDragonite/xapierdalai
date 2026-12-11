import type { MailMessage } from '../mail/mail.service';
import { RESET_CODE_TTL_MINUTES } from './auth.constants';

const escapeHtml = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ] as string,
  );

/** Polish e-mail with the 6-digit reset code (plain text + simple dark HTML matching the app). */
export function passwordResetMail(
  to: string,
  username: string,
  code: string,
): MailMessage {
  const text = [
    `Cześć ${username},`,
    '',
    'ktoś (miejmy nadzieję, że Ty) poprosił o zmianę hasła do XapierdalAI.',
    '',
    `Twój kod: ${code}`,
    '',
    `Wpisz go w aplikacji w ciągu ${RESET_CODE_TTL_MINUTES} minut. Kod działa tylko raz.`,
    'Jeśli to nie Ty – zignoruj tę wiadomość, hasło się nie zmieni.',
    '',
    'Zapomnieć hasła to jedno. Zapomnieć o swoich celach – to już inna rozmowa.',
    'XapierdalAI',
  ].join('\n');
  const html = `<!DOCTYPE html><html lang="pl"><body style="margin:0;padding:24px;background:#0E0E11;font-family:Arial,Helvetica,sans-serif;color:#F2F2F5">
<div style="max-width:480px;margin:0 auto">
<p style="font-size:16px">Cześć ${escapeHtml(username)},</p>
<p style="font-size:16px">ktoś (miejmy nadzieję, że Ty) poprosił o zmianę hasła do XapierdalAI.</p>
<p style="font-size:14px;color:#A0A0AB;margin-bottom:4px">Twój kod:</p>
<p style="font-size:36px;font-weight:bold;letter-spacing:8px;color:#FF4D2E;margin:0 0 16px">${code}</p>
<p style="font-size:14px">Wpisz go w aplikacji w ciągu ${RESET_CODE_TTL_MINUTES} minut. Kod działa tylko raz.<br>Jeśli to nie Ty – zignoruj tę wiadomość, hasło się nie zmieni.</p>
<p style="font-size:14px;color:#A0A0AB">Zapomnieć hasła to jedno. Zapomnieć o swoich celach – to już inna rozmowa.<br>XapierdalAI</p>
</div></body></html>`;
  return { to, subject: `Kod do zmiany hasła: ${code}`, text, html };
}
