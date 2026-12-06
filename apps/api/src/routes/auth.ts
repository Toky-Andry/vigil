import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { adminCredentials, hashPassword, createSession, destroySession, findSession, loginCredentials, sessionKey, verifyPassword } from "../auth.js";
import { corsOrigins } from "../config.js";
import { pool } from "../db.js";
import { confirmVerification, requestVerification, sendVerification, verificationInfo, type SendVerification } from "../email-verification.js";
import { oauthRoutes } from "./oauth.js";
import { configuredGoogle } from "../google-identity.js";
import { configuredGithub } from "../github-identity.js";
import type { OAuthProvider } from "../oauth-identity.js";
import { accountDeletionRoutes, type SendDeletion } from "./account-deletion.js";

export async function authRoutes(
  app: FastifyInstance, options: { sendVerification?: SendVerification; sendDeletion?: SendDeletion; google?: OAuthProvider; github?: OAuthProvider } = {},
) {
  const send = options.sendVerification ?? sendVerification;
  app.addHook("onRequest", async (req, reply) => {
    reply.header("cache-control", "no-store");
    if (req.method === "POST" && req.headers.origin && !corsOrigins.includes(req.headers.origin)) {
      return reply.code(403).send({ error: "origin_not_allowed" });
    }
  });

  app.post("/auth/register", async (req, reply) => {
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
    const body = loginCredentials.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: "invalid_credentials" });

    const { rows } = await pool.query<{ id: string; email: string; password_hash: string | null; emailVerified: boolean }>(
      `SELECT id, email, password_hash, email_verified_at IS NOT NULL AS "emailVerified" FROM users WHERE lower(email) = lower($1)`,
      [body.data.email],
    );
    const user = rows[0];
    if (!user?.password_hash || !(await verifyPassword(body.data.password, user.password_hash))) {
      return reply.code(401).send({ error: "invalid_credentials" });
    }

    await createSession(user.id, reply);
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

  await app.register(oauthRoutes, { prefix: "/auth/google", name: "google", provider: options.google ?? configuredGoogle(), sendVerification: send });
  await app.register(oauthRoutes, { prefix: "/auth/github", name: "github", provider: options.github ?? configuredGithub(), sendVerification: send });
  await app.register(accountDeletionRoutes, { prefix: "/auth/account", send: options.sendDeletion });
}
