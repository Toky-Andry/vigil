import type { FastifyInstance } from "fastify";
import { adminCredentials, hashPassword, createSession, destroySession, findSession, loginCredentials, sessionKey, verifyPassword } from "../auth.js";
import { corsOrigins } from "../config.js";
import { pool } from "../db.js";

export async function authRoutes(app: FastifyInstance) {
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
    try {
      await db.query("BEGIN");
      const { rows } = await db.query(
        "INSERT INTO users (email,password_hash) VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING id,email", [email, hash],
      );
      if (!rows.length) {
        await db.query("ROLLBACK");
        return reply.code(409).send({ error: "email_unavailable" });
      }
      await createSession(rows[0].id, reply, db);
      await db.query("COMMIT");
      return reply.code(201).send({ user: rows[0] });
    } catch (error) {
      await db.query("ROLLBACK");
      throw error;
    } finally {
      db.release();
    }
  });

  app.post("/auth/login", async (req, reply) => {
    const body = loginCredentials.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: "invalid_credentials" });

    const { rows } = await pool.query<{ id: string; email: string; password_hash: string }>(
      "SELECT id, email, password_hash FROM users WHERE lower(email) = lower($1)",
      [body.data.email],
    );
    const user = rows[0];
    if (!user || !(await verifyPassword(body.data.password, user.password_hash))) {
      return reply.code(401).send({ error: "invalid_credentials" });
    }

    await createSession(user.id, reply);
    return { user: { id: user.id, email: user.email } };
  });

  app.get("/auth/me", async (req, reply) => {
    const session = await findSession(sessionKey(req));
    if (!session) return reply.code(401).send({ error: "authentication_required" });
    return { user: { id: session.id, email: session.email } };
  });

  app.post("/auth/logout", async (req, reply) => {
    await destroySession(req, reply);
    return reply.code(204).send();
  });
}
