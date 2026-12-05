import { randomBytes } from "node:crypto";
import nodemailer from "nodemailer";
import { tokenHash } from "./auth.js";
import { config } from "./config.js";
import { pool } from "./db.js";

export type SendVerification = (email: string, token: string) => Promise<void>;

const smtp = config.VIGIL_SMTP_URL ?? (process.env.NODE_ENV !== "production" ? "smtp://127.0.0.1:1025" : undefined);
const sender = config.VIGIL_MAIL_FROM ?? (process.env.NODE_ENV !== "production" ? "Vigil <no-reply@vigil.test>" : undefined);
const smtpUrl = smtp ? new URL(smtp) : null;
const expiresInSeconds = 60;
const usingMailpit = process.env.NODE_ENV !== "production"
  && smtpUrl?.protocol === "smtp:"
  && ["localhost", "127.0.0.1"].includes(smtpUrl.hostname)
  && smtpUrl.port === "1025";
export const verificationInfo = {
  expiresInSeconds,
  ...(usingMailpit && { inboxUrl: "http://localhost:8025" }),
};

smtpUrl?.searchParams.set("connectionTimeout", "5000");
smtpUrl?.searchParams.set("greetingTimeout", "5000");
smtpUrl?.searchParams.set("socketTimeout", "10000");
if (process.env.NODE_ENV === "production" && smtpUrl?.protocol === "smtp:") {
  smtpUrl.searchParams.set("requireTLS", "true");
}
const transport = smtpUrl ? nodemailer.createTransport(smtpUrl.toString()) : undefined;

export const sendVerification: SendVerification = async (email, token) => {
  if (!transport || !sender) throw new Error("Verification mail is not configured");
  const url = new URL("/verify-email", config.VIGIL_WEB_ORIGIN);
  url.hash = "confirm=" + token;
  await transport.sendMail({
    from: sender,
    to: email,
    subject: "Confirmez votre adresse e-mail sur Vigil",
    text: `Ouvrez ce lien dans le navigateur utilisé pour vous connecter à Vigil :\n\n${url}\n\nLe lien est valable ${expiresInSeconds} secondes à partir de l’envoi et ne peut être utilisé qu’une fois. Si vous n’êtes pas à l’origine de cette demande, ignorez ce message.`,
  });
};

export async function requestVerification(
  user: { id: string; email: string }, key: string, send: SendVerification,
): Promise<"sent" | "rate_limited" | "unavailable"> {
  const token = randomBytes(32).toString("base64url");
  const hash = tokenHash(token);
  const { rowCount } = await pool.query(
    `INSERT INTO email_verifications (user_id, session_hash, token_hash, sent_at, expires_at)
     SELECT id, $2, $3, now(), now() + make_interval(secs => $4) FROM users
     WHERE id=$1 AND email_verified_at IS NULL
     ON CONFLICT (user_id) DO UPDATE SET
       session_hash=EXCLUDED.session_hash, token_hash=EXCLUDED.token_hash,
       sent_at=EXCLUDED.sent_at, expires_at=EXCLUDED.expires_at
     WHERE email_verifications.sent_at <= now() - interval '60 seconds'`,
    [user.id, key, hash, expiresInSeconds],
  );
  if (!rowCount) return "rate_limited";
  try {
    await send(user.email, token);
    return "sent";
  } catch {
    await pool.query("DELETE FROM email_verifications WHERE user_id=$1 AND token_hash=$2", [user.id, hash]);
    return "unavailable";
  }
}

export async function confirmVerification(userId: string, key: string, token: string): Promise<boolean> {
  const { rowCount } = await pool.query(
    `WITH consumed AS (
       DELETE FROM email_verifications AS v USING user_sessions AS s
       WHERE v.user_id=$1 AND v.session_hash=$2 AND v.token_hash=$3 AND v.expires_at>now()
         AND v.sent_at>now()-make_interval(secs => $4)
         AND s.token_hash=v.session_hash AND s.user_id=v.user_id AND s.expires_at>now()
       RETURNING v.user_id
     )
     UPDATE users SET email_verified_at=now() FROM consumed
     WHERE users.id=consumed.user_id AND users.email_verified_at IS NULL`,
    [userId, key, tokenHash(token), expiresInSeconds],
  );
  return rowCount === 1;
}
