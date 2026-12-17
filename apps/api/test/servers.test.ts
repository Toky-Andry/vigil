import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import Fastify from "fastify";
import { subscribe } from "../src/events/bus.js";

test("Créer un serveur, révoquer son agent et effacer son historique", async () => {
  assert.ok(process.env.VIGIL_TEST_DATABASE_URL, "Définissez VIGIL_TEST_DATABASE_URL vers une base de test migrée.");
  process.env.DATABASE_URL = process.env.VIGIL_TEST_DATABASE_URL;
  const { pool } = await import("../src/db.js");
  const { hashKey } = await import("../src/apiKey.js");
  const { hashPassword, requireUser } = await import("../src/auth.js");
  const { authRoutes } = await import("../src/routes/auth.js");
  const { serverRoutes } = await import("../src/routes/servers.js");
  const { ingestRoutes } = await import("../src/routes/ingest.js");
  const app = Fastify();
  const name = `agent-test-${randomUUID()}`;
  const otherName = `${name}-temoin`;
  const email = `${name}@example.test`;
  try {
    await app.register(authRoutes);
    await app.register(ingestRoutes);
    await app.register(async (dashboard) => {
      dashboard.addHook("onRequest", requireUser);
      await dashboard.register(serverRoutes);
    });
    const password = randomUUID();
    await pool.query("INSERT INTO users (email, password_hash, email_verified_at) VALUES ($1, $2, now())", [email, await hashPassword(password)]);
    const login = await app.inject({ method: "POST", url: "/auth/login", payload: { email, password } });
    assert.equal(login.statusCode, 200);
    const headers = { cookie: `vigil_session=${login.cookies[0].value}` };
    const request = { method: "POST" as const, url: "/servers", payload: { name, ip: "2001:db8::1", os: "Linux" } };
    assert.equal((await app.inject(request)).statusCode, 401);
    assert.equal((await app.inject({ ...request, headers: { ...headers, origin: "https://unrelated.invalid" } })).statusCode, 403);
    for (const payload of [{ name: "  " }, { name, ip: "incorrect" }]) {
      assert.equal((await app.inject({ ...request, headers, payload })).statusCode, 400);
    }
    const responses = await Promise.all([app.inject({ ...request, headers }), app.inject({ ...request, headers })]);
    assert.deepEqual(responses.map((response) => response.statusCode).sort(), [201, 409]);
    const created = responses.find((response) => response.statusCode === 201)!;
    assert.equal(created.headers["cache-control"], "no-store");
    const { id, api_key } = created.json<{ id: string; api_key: string }>();
    assert.ok(api_key.startsWith("vgl_live_"));
    const hash = hashKey(api_key);
    const stored = await pool.query("SELECT api_key_hash FROM servers WHERE id = $1", [id]);
    assert.ok(stored.rows[0].api_key_hash === hash);
    const summary = async (includeRevoked = false) => {
      const response = await app.inject({ url: includeRevoked ? "/servers?include_revoked=true" : "/servers", headers });
      assert.equal(response.statusCode, 200);
      assert.ok(!response.body.includes(api_key) && !response.body.includes(hash));
      return response.json<{ id: string; ip: string; os: string; status: string; revoked_at: string | null }[]>().find((row) => row.id === id);
    };
    const initial = await summary();
    assert.equal(initial?.status, "offline");
    assert.equal(initial.ip, "2001:db8::1");
    assert.equal(initial.os, "Linux");
    const ingest = { method: "POST" as const, url: "/ingest", headers: { "x-api-key": api_key },
      payload: { cpu_pct: 61, ram_pct: 50, disk_pct: 30 } };
    assert.equal((await app.inject({ ...ingest, payload: { ...ingest.payload, interval_s: 0 } })).statusCode, 400);
    const sample = { ...ingest, payload: { ...ingest.payload, interval_s: 2.5, ts: new Date().toISOString() } };
    let notifications = 0;
    const unsubscribe = subscribe(event => {
      if (event.type === "metric" && event.server_id === id) notifications++;
    });
    try {
      const responses = await Promise.all([app.inject(sample), app.inject(sample)]);
      assert.deepEqual(responses.map(response => response.statusCode), [202, 202]);
      assert.equal(notifications, 1, "Un seul événement pour une mesure reçue deux fois");
      assert.equal((await summary())?.status, "online");
      await pool.query("UPDATE servers SET last_seen_at = now() - interval '2 minutes' WHERE id = $1", [id]);
      assert.equal((await app.inject(sample)).statusCode, 202);
      assert.equal((await summary())?.status, "offline");
      assert.equal(notifications, 1);
    } finally {
      unsubscribe();
    }
    assert.equal((await pool.query("SELECT interval_s FROM metrics WHERE server_id=$1", [id])).rows[0].interval_s, 2.5);

    const revoke = { method: "POST" as const, url: `/servers/${id}/revoke` };
    assert.equal((await app.inject(revoke)).statusCode, 401);
    assert.equal((await app.inject({ ...revoke, headers })).statusCode, 204);
    assert.equal((await app.inject(ingest)).statusCode, 401);
    assert.equal(await summary(), undefined);
    const archived = await summary(true);
    assert.equal(archived?.status, "revoked");
    assert.ok(archived.revoked_at);
    assert.equal((await app.inject({ ...revoke, headers })).statusCode, 204);
    assert.equal((await summary(true))?.revoked_at, archived.revoked_at);
    const detail = await app.inject({ url: `/servers/${id}/metrics`, headers });
    assert.equal(detail.statusCode, 200);
    assert.equal(detail.json().server.status, "revoked");
    assert.equal(detail.json().points[0].cpu_pct, 61);
    assert.ok(!detail.body.includes(api_key) && !detail.body.includes(hash));
    const samples = await pool.query("SELECT count(*)::int AS n FROM metrics WHERE server_id = $1", [id]);
    assert.equal(samples.rows[0].n, 1);

    const other = await app.inject({ ...request, headers, payload: { name: otherName } });
    assert.equal(other.statusCode, 201);
    const otherServer = other.json<{ id: string; api_key: string }>();
    for (const serverId of [id, otherServer.id]) {
      await pool.query("INSERT INTO incidents (server_id, method, severity, message) VALUES ($1, 'static', 'warning', 'Test')", [serverId]);
      await pool.query("INSERT INTO experiments (server_id, scenario, injected_at) VALUES ($1, 'cpu', now())", [serverId]);
    }
    const otherIngest = { ...ingest, headers: { "x-api-key": otherServer.api_key } };
    assert.equal((await app.inject(otherIngest)).statusCode, 202);
    const remove = { method: "DELETE" as const, url: `/servers/${id}` };
    assert.equal((await app.inject(remove)).statusCode, 401);
    assert.equal((await app.inject({ ...remove, headers: { ...headers, origin: "https://unrelated.invalid" } })).statusCode, 403);
    assert.equal((await app.inject({ ...remove, headers })).statusCode, 204);
    assert.equal((await app.inject({ ...remove, headers })).statusCode, 404);
    assert.equal(await summary(true), undefined);
    assert.equal((await app.inject({ url: `/servers/${id}/metrics`, headers })).statusCode, 404);
    for (const table of ["metrics", "incidents", "experiments"]) {
      const { rows } = await pool.query(
        `SELECT server_id FROM ${table} WHERE server_id IN ($1, $2)`, [id, otherServer.id],
      );
      assert.deepEqual(rows, [{ server_id: otherServer.id }]);
    }
    assert.equal((await app.inject({ method: "DELETE", url: `/servers/${otherServer.id}`, headers })).statusCode, 204);
    assert.equal((await app.inject(otherIngest)).statusCode, 401);
  } finally {
    await app.close();
    try {
      await pool.query("DELETE FROM servers WHERE name IN ($1, $2)", [name, otherName]);
      await pool.query("DELETE FROM users WHERE email = $1", [email]);
    } finally {
      await pool.end();
    }
  }
});
