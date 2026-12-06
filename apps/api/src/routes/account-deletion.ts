import { randomBytes } from "node:crypto";
import type { FastifyInstance } from "fastify";
import type { PoolClient } from "pg";
import { z } from "zod";
import { clearSessionCookie, findSession, notifySessionRevoked, sessionKey, tokenHash } from "../auth.js";
import { config } from "../config.js";
import { pool } from "../db.js";
import { notifyMemberRemoved } from "../events/bus.js";
import { sendMail, testInbox } from "../mail.js";

export type SendDeletion = (email: string, token: string) => Promise<void>;
const minutes = 10;
const confirmation = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/) });
const activeSession = "user_id=$1 AND token_hash=$2 AND expires_at>now()";
const activeDeletion = `user_id=$1 AND session_hash=$2 AND token_hash=$3 AND expires_at>now()
  AND EXISTS (SELECT 1 FROM user_sessions WHERE ${activeSession})`;

const sendDeletion: SendDeletion = async (email, token) => {
  const url = new URL("/settings", config.VIGIL_WEB_ORIGIN);
  url.hash = "delete=" + token;
  await sendMail(email, "Confirmez la suppression de votre compte Vigil",
    `Vous avez demandé la suppression de votre compte Vigil. Ouvrez ce lien dans le navigateur où vous avez fait la demande pour retrouver le récapitulatif et confirmer la suppression. Le lien expire après ${minutes} minutes.\n\n${url}\n\nSi vous n’êtes pas à l’origine de cette demande, ignorez ce message.`);
};

async function deletionPreview(user: { id: string; email: string }) {
  const { rows: [impact] } = await pool.query(
    `SELECT
       (SELECT count(*)::int FROM servers WHERE workspace_id=$1) AS servers,
       (SELECT count(*)::int FROM incidents i JOIN servers s ON s.id=i.server_id WHERE s.workspace_id=$1) AS incidents,
       (SELECT count(*)::int FROM experiments e JOIN servers s ON s.id=e.server_id WHERE s.workspace_id=$1) AS experiments,
       (SELECT count(*)::int FROM alert_rules WHERE workspace_id=$1) AS rules,
       (SELECT count(*)::int FROM workspace_members WHERE workspace_id=$1) AS members,
       (SELECT count(*)::int FROM workspace_members WHERE user_id=$1) AS "sharedWorkspaces"`,
    [user.id],
  );
  return { impact, email: user.email, expiresInMinutes: minutes, ...testInbox };
}

async function lockDeletionAccount(db: PoolClient, userId: string, key: string) {
  const { rows: [user] } = await db.query<{ email: string }>(
    "SELECT email FROM users WHERE id=$1 AND email_verified_at IS NOT NULL FOR UPDATE", [userId],
  );
  if (!user) return null;
  // Acquérir le verrou de session avant celui du lien, comme lors de la déconnexion.
  const session = await db.query(`SELECT 1 FROM user_sessions WHERE ${activeSession} FOR KEY SHARE`, [userId, key]);
  return session.rowCount === 1 ? user : null;
}

async function requestDeletion(userId: string, key: string, send: SendDeletion) {
  const token = randomBytes(32).toString("base64url");
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    const user = await lockDeletionAccount(db, userId, key);
    if (!user) {
      await db.query("ROLLBACK");
      return "unauthenticated";
    }
    const { rowCount } = await db.query(
      `INSERT INTO account_deletions (user_id, session_hash, token_hash, sent_at, expires_at)
       VALUES ($1, $2, $3, now(), now()+make_interval(mins => $4))
       ON CONFLICT (user_id) DO UPDATE SET session_hash=EXCLUDED.session_hash, token_hash=EXCLUDED.token_hash,
         sent_at=EXCLUDED.sent_at, expires_at=EXCLUDED.expires_at
       WHERE account_deletions.sent_at<=now()-interval '60 seconds'`,
      [userId, key, tokenHash(token), minutes],
    );
    if (!rowCount) {
      await db.query("ROLLBACK");
      return "rate_limited";
    }
    try {
      // Le lien précédent reste valide si l’envoi SMTP échoue.
      await send(user.email, token);
    } catch {
      await db.query("ROLLBACK");
      return "unavailable";
    }
    await db.query("COMMIT");
    return "sent";
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  } finally {
    db.release();
  }
}

async function deleteAccount(userId: string, key: string, token: string) {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    const user = await lockDeletionAccount(db, userId, key);
    if (!user) {
      await db.query("ROLLBACK");
      return null;
    }
    const consumed = await db.query(
      `DELETE FROM account_deletions WHERE ${activeDeletion}`,
      [userId, key, tokenHash(token)],
    );
    if (consumed.rowCount !== 1) {
      await db.query("ROLLBACK");
      return null;
    }
    const { rows: sessions } = await db.query<{ token_hash: string }>("SELECT token_hash FROM user_sessions WHERE user_id=$1", [userId]);
    const { rows: members } = await db.query<{ user_id: string }>("SELECT user_id FROM workspace_members WHERE workspace_id=$1", [userId]);
    await db.query("DELETE FROM workspace_invitations WHERE email=lower($1)", [user.email]);
    await db.query("DELETE FROM users WHERE id=$1", [userId]);
    await db.query("COMMIT");
    return { sessions, members };
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  } finally {
    db.release();
  }
}

export async function accountDeletionRoutes(app: FastifyInstance, options: { send?: SendDeletion }) {
  const send = options.send ?? sendDeletion;

  app.get("/deletion", async (req, reply) => {
    const user = await findSession(sessionKey(req));
    if (!user) return reply.code(401).send({ error: "authentication_required" });
    if (!user.emailVerified) return reply.code(403).send({ error: "email_verification_required" });
    return deletionPreview(user);
  });

  app.post("/deletion", async (req, reply) => {
    const key = sessionKey(req);
    const user = await findSession(key);
    if (!key || !user) return reply.code(401).send({ error: "authentication_required" });
    if (!user.emailVerified) return reply.code(403).send({ error: "email_verification_required" });
    const result = await requestDeletion(user.id, key, send);
    if (result === "unauthenticated") return reply.code(401).send({ error: "authentication_required" });
    if (result === "rate_limited") return reply.header("retry-after", "60").code(429).send({ error: "deletion_rate_limited" });
    if (result === "unavailable") return reply.code(503).send({ error: "deletion_mail_unavailable" });
    return reply.code(204).send();
  });

  app.post("/deletion/preview", async (req, reply) => {
    const key = sessionKey(req);
    const user = await findSession(key);
    if (!key || !user) return reply.code(401).send({ error: "authentication_required" });
    if (!user.emailVerified) return reply.code(403).send({ error: "email_verification_required" });
    const body = confirmation.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: "deletion_link_unavailable" });
    const result = await pool.query(`SELECT 1 FROM account_deletions WHERE ${activeDeletion}`,
      [user.id, key, tokenHash(body.data.token)],
    );
    if (result.rowCount !== 1) return reply.code(400).send({ error: "deletion_link_unavailable" });
    return deletionPreview(user);
  });

  app.post("/deletion/confirm", async (req, reply) => {
    const key = sessionKey(req);
    const user = await findSession(key);
    if (!key || !user) return reply.code(401).send({ error: "authentication_required" });
    if (!user.emailVerified) return reply.code(403).send({ error: "email_verification_required" });
    const body = confirmation.safeParse(req.body);
    const removed = body.success ? await deleteAccount(user.id, key, body.data.token) : null;
    if (!removed) return reply.code(400).send({ error: "deletion_link_unavailable" });
    for (const session of removed.sessions) notifySessionRevoked(session.token_hash);
    for (const member of removed.members) notifyMemberRemoved(user.id, member.user_id);
    clearSessionCookie(reply);
    return reply.code(204).send();
  });
}
