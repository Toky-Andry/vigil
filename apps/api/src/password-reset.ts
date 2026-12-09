import { randomBytes } from "node:crypto";
import { hashPassword } from "./auth.js";
import { config } from "./config.js";
import { pool } from "./db.js";
import { sendMail } from "./mail.js";
import { notifySessionRevoked, tokenHash } from "./auth.js";

export type SendPasswordReset = (email: string, token: string) => Promise<void>;

export const sendPasswordReset: SendPasswordReset = async (email, token) => {
  const url = new URL("/reset-password", config.VIGIL_WEB_ORIGIN);
  // Le fragment n'est pas envoyé au serveur, ni dans le Referer, ni dans les journaux.
  url.hash = "token=" + token;
  await sendMail(
    email,
    "Réinitialisez votre mot de passe Vigil",
    `Ouvrez ce lien pour choisir un nouveau mot de passe :\n\n${url}\n\nLe lien est valable 30 minutes et ne peut être utilisé qu’une fois. Si vous n’êtes pas à l’origine de cette demande, ignorez ce message.`,
  );
};

export async function requestPasswordReset(email: string, send: SendPasswordReset): Promise<void> {
  const { rows } = await pool.query<{ id: string; email: string }>(
    "SELECT id, email FROM users WHERE lower(email) = lower($1)",
    [email],
  );
  const user = rows[0];
  if (!user) return;

  const token = randomBytes(32).toString("base64url");
  const hash = tokenHash(token);

  const { rowCount } = await pool.query(
    `INSERT INTO password_resets (user_id, token_hash, expires_at)
     VALUES ($1, $2, now() + interval '30 minutes')
     ON CONFLICT (user_id) DO UPDATE SET
       token_hash = EXCLUDED.token_hash,
       created_at = now(),
       expires_at = EXCLUDED.expires_at
     WHERE password_resets.created_at <= now() - interval '60 seconds'`,
    [user.id, hash],
  );

  if (!rowCount) return;
  try {
    await send(user.email, token);
  } catch {
    await pool.query("DELETE FROM password_resets WHERE user_id = $1 AND token_hash = $2", [user.id, hash]);
  }
}

export async function confirmPasswordReset(token: string, newPassword: string): Promise<boolean> {
  const hash = tokenHash(token);
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    const { rows: resetRows } = await db.query<{ user_id: string }>(
      "SELECT user_id FROM password_resets WHERE token_hash = $1 AND expires_at > now()",
      [hash],
    );
    const reset = resetRows[0];
    if (!reset) {
      await db.query("ROLLBACK");
      return false;
    }

    const passwordHash = await hashPassword(newPassword);
    await db.query("UPDATE users SET password_hash = $1 WHERE id = $2", [passwordHash, reset.user_id]);

    const { rows: sessions } = await db.query<{ token_hash: string }>(
      "SELECT token_hash FROM user_sessions WHERE user_id = $1",
      [reset.user_id],
    );
    await db.query("DELETE FROM user_sessions WHERE user_id = $1", [reset.user_id]);
    await db.query("DELETE FROM password_resets WHERE user_id = $1", [reset.user_id]);
    await db.query("COMMIT");

    for (const session of sessions) {
      notifySessionRevoked(session.token_hash);
    }
    return true;
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  } finally {
    db.release();
  }
}