import { randomBytes } from "node:crypto";
import { tokenHash } from "./auth.js";
import { config } from "./config.js";
import { pool } from "./db.js";
import { sendMail, testInbox } from "./mail.js";
import { actionEmail } from "./action-email.js";

export type SendVerification = (email: string, token: string) => Promise<void>;

const expiresInSeconds = config.VIGIL_VERIFICATION_TTL_S;
export const verificationInfo = { expiresInSeconds, ...testInbox };

export const sendVerification: SendVerification = async (email, token) => {
  const url = new URL("/verify-email", config.VIGIL_WEB_ORIGIN);
  url.hash = "confirm=" + token;
  const duration = expiresInSeconds % 60 === 0 ? `${expiresInSeconds / 60} min` : `${expiresInSeconds} s`;
  const subject = "Confirmez votre adresse e-mail sur Vigil";
  const intro = "Pour accéder à votre espace Vigil, ouvrez ce lien dans le navigateur où vous avez commencé votre inscription.";
  const validity = `Ce lien à usage unique est valable ${duration} après l’envoi.`;
  const safety = "Si vous n’avez pas demandé cette confirmation, ignorez cet e-mail.";
  const text = `${subject}\n\n${intro}\n\n${url}\n\n${validity}\n\n${safety}`;
  const html = actionEmail({ url, subject, title: "Confirmez votre adresse e-mail", intro, validity, safety, action: "Confirmer mon adresse" });
  await sendMail(email, subject, text, html);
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
