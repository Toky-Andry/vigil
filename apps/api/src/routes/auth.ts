import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { adminCredentials, hashPassword, createSession, destroySession, findSession, loginCredentials, sessionKey, verifyPassword } from "../auth.js";
import { trustedOrigin } from "../config.js";
import { pool } from "../db.js";
import { confirmVerification, requestVerification, sendVerification, verificationInfo, type SendVerification } from "../email-verification.js";
import { oauthRoutes } from "./oauth.js";
import { configuredGoogle } from "../google-identity.js";
import { configuredGithub } from "../github-identity.js";
import type { OAuthProvider } from "../oauth-identity.js";
import { accountDeletionRoutes, type SendDeletion } from "./account-deletion.js";
import { checkRateLimit } from "../rate-limit.js";
import {
  confirmPasswordReset,
  requestPasswordReset,
  sendPasswordReset as defaultSendPasswordReset,
  type SendPasswordReset,
} from "../password-reset.js";

export async function authRoutes(
  app: FastifyInstance, options: { sendVerification?: SendVerification; sendDeletion?: SendDeletion; sendPasswordReset?: SendPasswordReset; google?: OAuthProvider; github?: OAuthProvider } = {},
) {
  const send = options.sendVerification ?? sendVerification;
  const sendReset = options.sendPasswordReset ?? defaultSendPasswordReset;
  app.addHook("onRequest", async (req, reply) => {
    reply.header("cache-control", "no-store");
    if (!["GET", "HEAD", "OPTIONS"].includes(req.method) && !trustedOrigin(req.headers.origin)) {
      return reply.code(403).send({ error: "origin_not_allowed" });
    }
  });

  app.post("/auth/register", async (req, reply) => {
    const registerLimit = checkRateLimit(`register:${req.ip}`, 5, 60 * 60 * 1000);
    if (!registerLimit.allowed) {
      return reply.header("retry-after", String(registerLimit.retryAfter)).code(429).send({ error: "rate_limited" });
    }
    const parsed = adminCredentials.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_registration" });
    const { email, password } = parsed.data;
    const hash = await hashPassword(password);
    const db = await pool.connect();
    let user: { id: string; email: string };
    let key: string;
    try {
      await db.query("BEGIN");
      const { rows } = await db.query<{ id: string; email: string }>(
        "INSERT INTO users (email,password_hash) VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING id,email", [email, hash],
      );
      if (!rows.length) {
        await db.query("ROLLBACK");
        return reply.code(409).send({ error: "email_unavailable" });
      }
      user = rows[0];
      key = await createSession(user.id, reply, db);
      await db.query("COMMIT");
    } catch (error) {
      await db.query("ROLLBACK");
      throw error;
    } finally {
      db.release();
    }
    const verificationDelivery = await requestVerification(user, key, send);
    return reply.code(201).send({ user: { ...user, emailVerified: false }, verificationDelivery });
  });

  app.post("/auth/login", async (req, reply) => {
    const ipLimit = checkRateLimit(`login-ip:${req.ip}`, 30, 15 * 60 * 1000);
    if (!ipLimit.allowed) {
      return reply.header("retry-after", String(ipLimit.retryAfter)).code(429).send({ error: "rate_limited" });
    }
    const body = loginCredentials.safeParse(req.body);
    const loginEmail = body.success ? body.data.email.toLowerCase() : "unknown";
    const loginLimit = checkRateLimit(`login:${loginEmail}:${req.ip}`, 5, 15 * 60 * 1000);
    if (!loginLimit.allowed) {
      return reply.header("retry-after", String(loginLimit.retryAfter)).code(429).send({ error: "rate_limited" });
    }
    if (!body.success) return reply.code(400).send({ error: "invalid_credentials" });

    const { rows } = await pool.query<{ id: string; email: string; password_hash: string | null; emailVerified: boolean }>(
      `SELECT id, email, password_hash, email_verified_at IS NOT NULL AS "emailVerified" FROM users WHERE lower(email) = lower($1)`,
      [body.data.email],
    );
    const user = rows[0];
    if (!user?.password_hash || !(await verifyPassword(body.data.password, user.password_hash))) {
      return reply.code(401).send({ error: "invalid_credentials" });
    }

    // Le calcul scrypt se fait hors transaction. Revérifier ensuite le compte
    // sous verrou pour sérialiser la création avec la réinitialisation.
    const db = await pool.connect();
    try {
      await db.query("BEGIN");
      const current = await db.query(
        "SELECT 1 FROM users WHERE id = $1 AND password_hash = $2 FOR SHARE",
        [user.id, user.password_hash],
      );
      if (!current.rowCount) {
        await db.query("ROLLBACK");
        return reply.code(401).send({ error: "invalid_credentials" });
      }
      await createSession(user.id, reply, db);
      await db.query("COMMIT");
    } catch (error) {
      reply.removeHeader("set-cookie");
      await db.query("ROLLBACK");
      throw error;
    } finally {
      db.release();
    }
    return { user: { id: user.id, email: user.email, emailVerified: user.emailVerified } };
  });

  app.get("/auth/me", async (req, reply) => {
    const session = await findSession(sessionKey(req));
    if (!session) return reply.code(401).send({ error: "authentication_required" });
    return { user: {
      id: session.id,
      email: session.email,
      emailVerified: session.emailVerified,
      ...(!session.emailVerified && { verification: verificationInfo }),
    } };
  });

  app.post("/auth/verification/resend", async (req, reply) => {
    const resendLimit = checkRateLimit(`verification-resend:${req.ip}`, 10, 15 * 60 * 1000);
    if (!resendLimit.allowed) {
      return reply.header("retry-after", String(resendLimit.retryAfter)).code(429).send({ error: "rate_limited" });
    }
    const key = sessionKey(req);
    const user = await findSession(key);
    if (!key || !user) return reply.code(401).send({ error: "authentication_required" });
    if (user.emailVerified) return reply.code(204).send();
    const result = await requestVerification(user, key, send);
    if (result === "rate_limited") return reply.header("retry-after", "60").code(429).send({ error: "verification_rate_limited" });
    if (result === "unavailable") return reply.code(503).send({ error: "verification_mail_unavailable" });
    return reply.code(204).send();
  });

  app.post("/auth/verification/confirm", async (req, reply) => {
    const key = sessionKey(req);
    const user = await findSession(key);
    if (!key || !user) return reply.code(401).send({ error: "authentication_required" });
    const body = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/) }).safeParse(req.body);
    if (!body.success || !(await confirmVerification(user.id, key, body.data.token))) {
      return reply.code(400).send({ error: "verification_link_unavailable" });
    }
    return reply.code(204).send();
  });

  app.post("/auth/logout", async (req, reply) => {
    await destroySession(req, reply);
    return reply.code(204).send();
  });

  app.post("/auth/password/request", async (req, reply) => {
    const requestLimit = checkRateLimit(`password-request:${req.ip}`, 5, 60 * 60 * 1000);
    if (!requestLimit.allowed) {
      return reply.header("retry-after", String(requestLimit.retryAfter)).code(429).send({ error: "rate_limited" });
    }
    const body = z.object({ email: z.string().trim().email().max(254).toLowerCase() }).safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: "invalid_request" });
    await requestPasswordReset(body.data.email, sendReset);
    return reply.code(204).send();
  });

  app.post("/auth/password/confirm", async (req, reply) => {
    const limit = checkRateLimit(`password-confirm:${req.ip}`, 10, 15 * 60 * 1000);
    if (!limit.allowed) {
      return reply.header("retry-after", String(limit.retryAfter)).code(429).send({ error: "rate_limited" });
    }
    const body = z.object({
      token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
      password: z.string().min(12).max(256),
    }).safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: "invalid_reset" });
    const ok = await confirmPasswordReset(body.data.token, body.data.password);
    if (!ok) return reply.code(400).send({ error: "reset_link_unavailable" });
    return reply.code(204).send();
  });

  await app.register(oauthRoutes, { prefix: "/auth/google", name: "google", provider: options.google ?? configuredGoogle(), sendVerification: send });
  await app.register(oauthRoutes, { prefix: "/auth/github", name: "github", provider: options.github ?? configuredGithub(), sendVerification: send });
  await app.register(accountDeletionRoutes, { prefix: "/auth/account", send: options.sendDeletion });
}
