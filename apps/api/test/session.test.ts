import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import test from "node:test";
import Fastify from "fastify";
import websocket from "@fastify/websocket";

test("Une déconnexion ou une expiration ferme la session HTTP et son flux en direct", async (t) => {
  assert.ok(process.env.VIGIL_TEST_DATABASE_URL, "Définissez VIGIL_TEST_DATABASE_URL vers une base de test migrée.");
  process.env.DATABASE_URL = process.env.VIGIL_TEST_DATABASE_URL;
  const { pool } = await import("../src/db.js");
  const { hashPassword } = await import("../src/auth.js");
  const { authRoutes } = await import("../src/routes/auth.js");
  const { streamRoutes } = await import("../src/routes/stream.js");
  const { publish } = await import("../src/events/bus.js");
  const app = Fastify();
  const email = `session-${randomUUID()}@example.test`;
  const password = randomUUID();
  t.after(async () => {
    await app.close();
    try {
      await pool.query("DELETE FROM users WHERE email = $1", [email]);
    } finally {
      await pool.end();
    }
  });
  await app.register(websocket);
  await app.register(authRoutes);
  await app.register(streamRoutes);
  await app.ready();
  const { rows: [user] } = await pool.query(
    "INSERT INTO users (email, password_hash, email_verified_at) VALUES ($1, $2, now()) RETURNING id",
    [email, await hashPassword(password)],
  );

  for (const scenario of ["déconnexion", "expiration"]) {
    await t.test(scenario, async () => {
      const login = await app.inject({ method: "POST", url: "/auth/login", payload: { email, password } });
      assert.equal(login.statusCode, 200);
      const headers = { cookie: `vigil_session=${login.cookies[0].value}` };
      if (scenario === "expiration") {
        await pool.query("UPDATE user_sessions SET expires_at = now() + interval '2 seconds' WHERE user_id = $1", [user.id]);
      }
      const socket = await app.injectWS("/ws", { headers });
      // Attendre un événement reçu garantit que le flux est déjà abonné.
      const timer = setInterval(() => publish({ type: "metric", server_id: "fixture" }, user.id), 20);
      try {
        await once(socket, "message", { signal: AbortSignal.timeout(5000) });
        const closed = once(socket, "close", { signal: AbortSignal.timeout(5000) });
        if (scenario === "déconnexion") {
          const logout = await app.inject({ method: "POST", url: "/auth/logout", headers });
          assert.equal(logout.statusCode, 204);
        }
        assert.equal((await closed)[0], 1008);
        assert.equal((await app.inject({ url: "/auth/me", headers })).statusCode, 401);
      } finally {
        clearInterval(timer);
        socket.terminate();
      }
    });
  }
});
