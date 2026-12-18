import nodemailer from "nodemailer";
import { config } from "./config.js";

const development = process.env.NODE_ENV !== "production";
const brevoKey = config.VIGIL_BREVO_API_KEY;
const smtp = config.VIGIL_SMTP_URL ?? (development && !brevoKey ? "smtp://127.0.0.1:1025" : undefined);
const sender = config.VIGIL_MAIL_FROM ?? (development ? "Vigil <no-reply@vigil.test>" : undefined);
const smtpUrl = smtp ? new URL(smtp) : null;
const usingMailpit = development && smtpUrl?.protocol === "smtp:"
  && ["localhost", "127.0.0.1"].includes(smtpUrl.hostname) && smtpUrl.port === "1025";

export const testInbox = usingMailpit ? { inboxUrl: "http://localhost:8025" } : {};

smtpUrl?.searchParams.set("connectionTimeout", "5000");
smtpUrl?.searchParams.set("greetingTimeout", "5000");
smtpUrl?.searchParams.set("socketTimeout", "10000");
if (!development && smtpUrl?.protocol === "smtp:") smtpUrl.searchParams.set("requireTLS", "true");
const transport = smtpUrl ? nodemailer.createTransport(smtpUrl.toString()) : undefined;

export async function sendMail(to: string, subject: string, text: string, html?: string) {
  if (brevoKey && sender) {
    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": brevoKey, "content-type": "application/json" },
      body: JSON.stringify({ sender: { name: "Vigil", email: sender }, to: [{ email: to }], subject, textContent: text, htmlContent: html }),
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    await response.body?.cancel();
    if (!response.ok) throw new Error(`Brevo HTTP ${response.status}`);
    return;
  }
  if (!transport || !sender) throw new Error("Mail delivery is not configured");
  await transport.sendMail({ from: sender, to, subject, text, html });
}
