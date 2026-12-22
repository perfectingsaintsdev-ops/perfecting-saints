import nodemailer from 'nodemailer';
import { config } from '../config.js';

let transporter: nodemailer.Transporter | null = null;

function getTransporter(): nodemailer.Transporter | null {
  if (!config.smtp.host) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.port === 465,
      auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined,
    });
  }
  return transporter;
}

export interface MailInput {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export async function sendMail(input: MailInput): Promise<{ sent: boolean; skipped?: string }> {
  if (!input.to) return { sent: false, skipped: 'no recipient' };
  const t = getTransporter();
  if (!t) {
    console.log(`[mail:dev] to=${input.to} subject=${JSON.stringify(input.subject)}`);
    return { sent: false, skipped: 'SMTP not configured' };
  }
  try {
    await t.sendMail({ from: config.smtp.from, to: input.to, subject: input.subject, text: input.text, html: input.html });
    return { sent: true };
  } catch (e) {
    console.error('[mail] send failed', e);
    return { sent: false, skipped: 'send failed' };
  }
}

export function mailTemplate(title: string, bodyHtml: string): string {
  return `<!doctype html><html><body style="margin:0;background:#F5F5FB;font-family:Figtree,Segoe UI,Arial,sans-serif;color:#181A38">
<div style="max-width:560px;margin:0 auto;padding:24px">
<div style="background:#14163A;color:#fff;border-radius:16px 16px 0 0;padding:20px 24px;font-weight:800;font-size:20px">
<span style="color:#F29A2E">&#9679;</span> Perfecting Centre Church</div>
<div style="background:#fff;border:1px solid #E1E2F0;border-top:0;border-radius:0 0 16px 16px;padding:24px">
<h1 style="font-size:22px;margin:0 0 12px">${title}</h1>
<div style="font-size:16px;line-height:1.55">${bodyHtml}</div>
<p style="margin-top:24px;font-size:13px;color:#575A7B">Perfecting Centre Church office. This email was sent because you have an account or asked to hear from us. Reply to opt out at any time.</p>
</div></div></body></html>`;
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
}
