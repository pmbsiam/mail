import { env } from "@/lib/env.server";

export type OutboundLetter = {
  fromAddress: string;
  fromName: string;
  to: string[];
  cc: string[];
  bcc: string[];
  subject: string;
  text: string;
};

export function mailTransportConfigured(): boolean {
  return Boolean(env("RESEND_API_KEY") || (env("SMTP_HOST") && env("SMTP_USER") && env("SMTP_PASS")));
}

export function inboundConfigured(): boolean {
  return Boolean(env("INBOUND_MAIL_SECRET"));
}

export async function deliverOutside(
  message: OutboundLetter,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const recipients = [...message.to, ...message.cc, ...message.bcc];
  if (!recipients.length) return { ok: false, error: "No outside recipients." };
  const resend = env("RESEND_API_KEY");
  if (resend) return sendResend(resend, message);
  if (env("SMTP_HOST") && env("SMTP_USER") && env("SMTP_PASS")) return sendSmtp(message);
  return {
    ok: false,
    error: "Outside mail is not connected. Add RESEND_API_KEY or SMTP for socializor.xyz.",
  };
}

async function sendResend(
  key: string,
  message: OutboundLetter,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: `${message.fromName.replace(/[<>]/g, "")} <${message.fromAddress}>`,
      to: message.to,
      cc: message.cc.length ? message.cc : undefined,
      bcc: message.bcc.length ? message.bcc : undefined,
      subject: message.subject,
      text: message.text,
    }),
  });
  if (response.ok) return { ok: true };
  const detail = await response.text();
  return { ok: false, error: `Gmail delivery was refused (${response.status}). ${detail.slice(0, 180)}` };
}

async function sendSmtp(
  message: OutboundLetter,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const nodemailer = await import("nodemailer");
  const port = Number(env("SMTP_PORT") || "587");
  const transporter = nodemailer.createTransport({
    host: env("SMTP_HOST"),
    port,
    secure: port === 465,
    auth: { user: env("SMTP_USER"), pass: env("SMTP_PASS") },
  });
  await transporter.sendMail({
    from: `${message.fromName.replace(/[<>]/g, "")} <${message.fromAddress}>`,
    to: message.to,
    cc: message.cc,
    bcc: message.bcc,
    subject: message.subject,
    text: message.text,
    envelope: {
      from: message.fromAddress,
      to: [...message.to, ...message.cc, ...message.bcc],
    },
  });
  return { ok: true };
}
