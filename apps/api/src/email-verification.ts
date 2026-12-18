import { randomBytes } from "node:crypto";
import { tokenHash } from "./auth.js";
import { config } from "./config.js";
import { pool } from "./db.js";
import { sendMail, testInbox } from "./mail.js";

export type SendVerification = (email: string, token: string) => Promise<void>;

const expiresInSeconds = config.VIGIL_VERIFICATION_TTL_S;
export const verificationInfo = { expiresInSeconds, ...testInbox };

export const sendVerification: SendVerification = async (email, token) => {
  const url = new URL("/verify-email", config.VIGIL_WEB_ORIGIN);
  url.hash = "confirm=" + token;
  const duration = expiresInSeconds % 60 === 0 ? `${expiresInSeconds / 60} min` : `${expiresInSeconds} s`;
  const link = url.href.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  const subject = "Confirmez votre adresse e-mail sur Vigil";
  const intro = "Pour accéder à votre espace Vigil, ouvrez ce lien dans le navigateur où vous avez commencé votre inscription.";
  const validity = `Ce lien à usage unique est valable ${duration} après l’envoi.`;
  const safety = "Si vous n’avez pas demandé cette confirmation, ignorez cet e-mail.";
  const text = `${subject}\n\n${intro}\n\n${url}\n\n${validity}\n\n${safety}`;
  const html = `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${subject}</title></head>
<body style="margin:0;background:#eef2f9;font-family:Arial,sans-serif;color:#25334b">
<div style="display:none;max-height:0;overflow:hidden">Terminez votre inscription sur Vigil. ${validity}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;text-align:left">
<tr><td bgcolor="#151b28" style="padding:21px 26px;border-radius:16px 16px 0 0;color:#ffffff;font-size:20px;font-weight:bold">
<span style="color:#adc6ff;font-size:24px">V</span>&nbsp; Vigil</td></tr>
<tr><td style="padding:28px 26px;font-size:15px;line-height:1.6">
<h1 style="margin:0 0 12px;color:#151b28;font-size:23px;line-height:1.25">Confirmez votre adresse e-mail</h1>
<p style="margin:0">${intro}</p>
<table role="presentation" cellspacing="0" cellpadding="0" style="margin:24px 0"><tr>
<td bgcolor="#2053bf" style="border-radius:8px;padding:13px 22px"><a href="${link}" style="display:block;color:#ffffff;text-decoration:none;font-size:15px;font-weight:bold">Confirmer mon adresse</a></td>
</tr></table>
<p style="font-size:14px;margin:0 0 20px">${validity}</p>
<p style="border-top:1px solid #dfe5f0;padding-top:18px;margin:0 0 6px;font-size:13px;color:#495973">Si le bouton ne fonctionne pas, copiez ce lien dans votre navigateur.</p>
<a href="${link}" style="font-size:12px;color:#2053bf;word-break:break-all;overflow-wrap:anywhere">${link}</a>
</td></tr></table>
<p style="font-size:12px;color:#495973;line-height:1.5">${safety}</p>
</td></tr></table></body></html>`;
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
