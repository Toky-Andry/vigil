import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import test from "node:test";
import Fastify from "fastify";
import websocket from "@fastify/websocket";

test("Révocation des sessions HTTP et des flux en direct", async (t) => {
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
  let resetToken = "";
  await app.register(authRoutes, {
    sendPasswordReset: async (recipient: string, token: string) => {
      assert.equal(recipient, email);
      resetToken = token;
    },
  });
  await app.register(streamRoutes);
  await app.ready();
  await assert.rejects(app.injectWS("/ws"), /Unexpected server response: 401/);
  await assert.rejects(app.injectWS("/ws", { headers: { origin: "https://other.example" } }), /Unexpected server response: 403/);
  const { rows: [user] } = await pool.query(
    "INSERT INTO users (email, password_hash, email_verified_at) VALUES ($1, $2, now()) RETURNING id",
    [email, await hashPassword(password)],
  );

  await t.test("un lien expiré est refusé et un renvoi immédiat ne remplace pas le lien", async () => {
    const request = () => app.inject({ method: "POST", url: "/auth/password/request", payload: { email } });
    assert.equal((await request()).statusCode, 204);
    const first = resetToken;
    assert.ok(first);
    assert.equal((await request()).statusCode, 204);
    assert.equal(resetToken, first);
    await pool.query(
      "UPDATE password_resets SET created_at = now() - interval '31 minutes', expires_at = now() - interval '1 minute' WHERE user_id = $1",
      [user.id],
    );
    const expired = await app.inject({
      method: "POST", url: "/auth/password/confirm", payload: { token: first, password: randomUUID() },
    });
    assert.equal(expired.statusCode, 400);
    assert.equal(expired.json().error, "reset_link_unavailable");
    resetToken = "";
  });

  for (const scenario of ["déconnexion", "expiration", "réinitialisation à usage unique"]) {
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
        } else if (scenario === "réinitialisation à usage unique") {
          const request = await app.inject({ method: "POST", url: "/auth/password/request", payload: { email } });
          assert.equal(request.statusCode, 204);
          assert.ok(resetToken);
          const newPassword = randomUUID();
          const confirm = () => app.inject({
            method: "POST", url: "/auth/password/confirm", payload: { token: resetToken, password: newPassword },
          });
          const confirmations = await Promise.all([confirm(), confirm()]);
          assert.deepEqual(confirmations.map(response => response.statusCode).sort(), [204, 400]);
          assert.equal((await confirm()).statusCode, 400);
          const loginWith = (value: string) => app.inject({ method: "POST", url: "/auth/login", payload: { email, password: value } });
          assert.equal((await loginWith(password)).statusCode, 401);
          assert.equal((await loginWith(newPassword)).statusCode, 200);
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
