import type { FastifyInstance } from "fastify";
import { createSession, destroySession, findSession, loginCredentials, sessionKey, verifyPassword } from "../auth.js";
import { corsOrigins } from "../config.js";
import { pool } from "../db.js";

export async function authRoutes(app: FastifyInstance) {
  app.addHook("onRequest", async (req, reply) => {
    reply.header("cache-control", "no-store");
    if (req.method === "POST" && req.headers.origin && !corsOrigins.includes(req.headers.origin)) {
      return reply.code(403).send({ error: "origin_not_allowed" });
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
