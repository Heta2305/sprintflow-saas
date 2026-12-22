import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../config/env.js';

export interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
}

let cachedTransporter: Transporter | null = null;

function getSmtpConfig() {
  const missing: string[] = [];
  if (!env.SMTP_HOST) missing.push('SMTP_HOST');
  if (!env.SMTP_PORT) missing.push('SMTP_PORT');
  if (!env.SMTP_USER) missing.push('SMTP_USER');
  if (!env.SMTP_PASS) missing.push('SMTP_PASS');
  if (!env.EMAIL_FROM) missing.push('EMAIL_FROM');

  if (missing.length > 0) {
    throw new Error(`SMTP configuration error: missing environment variable(s) ${missing.join(', ')}`);
  }

  return {
    host: env.SMTP_HOST!,
    port: env.SMTP_PORT!,
    user: env.SMTP_USER!,
    pass: env.SMTP_PASS!,
    from: env.EMAIL_FROM!,
  };
}

function getTransporter(): { transporter: Transporter; from: string } {
  const config = getSmtpConfig();
  if (!cachedTransporter) {
    cachedTransporter = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.port === 465,
      auth: {
        user: config.user,
        pass: config.pass,
      },
    });
  }
  return { transporter: cachedTransporter, from: config.from };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function wrapEmailLayout(title: string, bodyHtml: string): string {
  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(title)}</title>
  </head>
  <body style="margin:0;padding:24px;background-color:#0f172a;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#e2e8f0;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background-color:#1e293b;border:1px solid #334155;border-radius:12px;overflow:hidden;">
      <tr>
        <td style="padding:20px 28px;border-bottom:1px solid #334155;background-color:#0f172a;">
          <span style="font-size:18px;font-weight:700;color:#818cf8;letter-spacing:-0.02em;">SprintFlow</span>
        </td>
      </tr>
      <tr>
        <td style="padding:28px;">
          ${bodyHtml}
        </td>
      </tr>
      <tr>
        <td style="padding:16px 28px;border-top:1px solid #334155;background-color:#0f172a;font-size:12px;color:#94a3b8;">
          If you did not request this email, you can safely ignore it.
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

const BREVO_API_URL = 'https://api.brevo.com/v3/smtp/email';

function parseEmailFrom(emailFrom: string): { name: string; email: string } {
  const trimmed = emailFrom.trim();
  const match = trimmed.match(/^(.*?)<([^>]+)>$/);
  if (match) {
    const rawName = match[1].trim().replace(/^["']|["']$/g, '').trim();
    const email = match[2].trim();
    return {
      name: rawName || 'SprintFlow',
      email,
    };
  }
  return {
    name: 'SprintFlow',
    email: trimmed,
  };
}

async function sendViaBrevo({ to, subject, html }: SendEmailInput): Promise<void> {
  if (!env.EMAIL_FROM) {
    throw new Error('Brevo configuration error: missing environment variable EMAIL_FROM');
  }

  const sender = parseEmailFrom(env.EMAIL_FROM);
  const response = await fetch(BREVO_API_URL, {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      'api-key': env.BREVO_API_KEY!,
    },
    body: JSON.stringify({
      sender,
      to: [{ email: to }],
      subject,
      htmlContent: html,
    }),
  });

  if (!response.ok) {
    const errorBody = await response.text().catch(() => '');
    console.error('[emailService] Brevo API error:', response.status, errorBody);
    throw new Error(`Brevo API error (${response.status}): ${errorBody || response.statusText}`);
  }
}

export async function sendEmail({ to, subject, html }: SendEmailInput): Promise<void> {
  if (env.BREVO_API_KEY) {
    await sendViaBrevo({ to, subject, html });
    return;
  }

  const { transporter, from } = getTransporter();
  await transporter.sendMail({
    from,
    to,
    subject,
    html,
  });
}

export async function sendVerificationOtpEmail(params: {
  to: string;
  name: string;
  otp: string;
}): Promise<void> {
  const safeName = escapeHtml(params.name);
  const safeOtp = escapeHtml(params.otp);
  const html = wrapEmailLayout(
    'Verify your SprintFlow email',
    `<h1 style="margin:0 0 12px;font-size:20px;color:#f8fafc;">Verify your email address</h1>
     <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#cbd5e1;">
       Hi ${safeName}, enter the 6-digit verification code below to activate your SprintFlow workspace.
     </p>
     <div style="margin:0 0 20px;padding:16px;text-align:center;background-color:#0f172a;border:1px solid #4f46e5;border-radius:10px;">
       <span style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:32px;font-weight:700;letter-spacing:8px;color:#a5b4fc;">${safeOtp}</span>
     </div>
     <p style="margin:0;font-size:13px;color:#94a3b8;">
       This code expires in <strong style="color:#e2e8f0;">10 minutes</strong>. Never share it with anyone.
     </p>`
  );

  await sendEmail({
    to: params.to,
    subject: 'Your SprintFlow verification code',
    html,
  });
}

export async function sendWorkspaceInviteEmail(params: {
  to: string;
  inviterName: string;
  orgName: string;
  role: string;
  token: string;
}): Promise<void> {
  const safeInviter = escapeHtml(params.inviterName);
  const safeOrg = escapeHtml(params.orgName);
  const safeRole = escapeHtml(params.role.toUpperCase());
  const inviteUrl = `${env.CLIENT_URL.replace(/\/+$/, '')}/invite/${encodeURIComponent(params.token)}`;

  const html = wrapEmailLayout(
    `Invitation to join ${params.orgName}`,
    `<h1 style="margin:0 0 12px;font-size:20px;color:#f8fafc;">You're invited to ${safeOrg}</h1>
     <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#cbd5e1;">
       <strong style="color:#f8fafc;">${safeInviter}</strong> invited you to collaborate in <strong style="color:#f8fafc;">${safeOrg}</strong> on SprintFlow.
     </p>
     <p style="margin:0 0 24px;font-size:14px;color:#cbd5e1;">
       Assigned role:
       <span style="display:inline-block;margin-left:6px;padding:3px 10px;border-radius:9999px;background-color:#312e81;border:1px solid #4f46e5;font-size:12px;font-weight:600;color:#c7d2fe;">
         ${safeRole}
       </span>
     </p>
     <p style="margin:0 0 24px;">
       <a href="${inviteUrl}" style="display:inline-block;padding:12px 22px;border-radius:8px;background-color:#4f46e5;color:#ffffff;font-size:14px;font-weight:600;text-decoration:none;">
         Accept Invitation
       </a>
     </p>
     <p style="margin:0 0 8px;font-size:12px;color:#94a3b8;">
       Or copy and paste this link into your browser (expires in 48 hours):
     </p>
     <p style="margin:0;font-size:12px;word-break:break-all;color:#818cf8;">${escapeHtml(inviteUrl)}</p>`
  );

  await sendEmail({
    to: params.to,
    subject: `${params.inviterName} invited you to join ${params.orgName} on SprintFlow`,
    html,
  });
}

export async function sendPasswordResetEmail(params: {
  to: string;
  name: string;
  token: string;
}): Promise<void> {
  const safeName = escapeHtml(params.name);
  const resetUrl = `${env.CLIENT_URL.replace(/\/+$/, '')}/reset-password/${encodeURIComponent(params.token)}`;

  const html = wrapEmailLayout(
    'Reset your SprintFlow password',
    `<h1 style="margin:0 0 12px;font-size:20px;color:#f8fafc;">Reset your password</h1>
     <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#cbd5e1;">
       Hi ${safeName}, we received a request to reset your SprintFlow password. Click the button below to choose a new password.
     </p>
     <p style="margin:0 0 24px;">
       <a href="${resetUrl}" style="display:inline-block;padding:12px 22px;border-radius:8px;background-color:#4f46e5;color:#ffffff;font-size:14px;font-weight:600;text-decoration:none;">
         Reset Password
       </a>
     </p>
     <p style="margin:0 0 8px;font-size:13px;color:#94a3b8;">
       This link expires in <strong style="color:#e2e8f0;">30 minutes</strong>.
     </p>
     <p style="margin:0;font-size:12px;word-break:break-all;color:#818cf8;">${escapeHtml(resetUrl)}</p>`
  );

  await sendEmail({
    to: params.to,
    subject: 'Reset your SprintFlow password',
    html,
  });
}
