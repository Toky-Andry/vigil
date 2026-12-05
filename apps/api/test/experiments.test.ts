import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import Fastify from "fastify";
import pg from "pg";

test("Essais réels depuis le site et attribution commune au site et à la CLI", async () => {
  const connectionString = process.env.VIGIL_TEST_DATABASE_URL;
  assert.ok(connectionString, "Définissez VIGIL_TEST_DATABASE_URL vers une base de test.");
  const db = new pg.Client({ connectionString });
  await db.connect();
  const schema = "experiment_test_" + randomUUID().replaceAll("-", "");
  const url = new URL(connectionString);
  url.searchParams.set("options", `-c search_path=${schema}`);
  process.env.DATABASE_URL = url.toString();
  const token = randomUUID();
  process.env.VIGIL_INTERNAL_TOKEN = token;
  const { pool } = await import("../src/db.js");
  const { hashPassword, requireUser } = await import("../src/auth.js");
  const { authRoutes } = await import("../src/routes/auth.js");
  const { experimentRoutes } = await import("../src/routes/experiments.js");
  const { evaluationRoutes } = await import("../src/routes/evaluation.js");
  const { internalRoutes } = await import("../src/routes/internal.js");
  const app = Fastify();
  try {
    await db.query(`CREATE SCHEMA ${schema}`);
    for (const file of ["001_init", "003_alerts", "004_auth", "005_workspaces", "006_email_verification"]) {
      await pool.query(await readFile(new URL(`../../../infra/db/${file}.sql`, import.meta.url), "utf8"));
    }
    await app.register(authRoutes);
    await app.register(async (dashboard) => {
      dashboard.addHook("onRequest", requireUser);
      await dashboard.register(experimentRoutes);
      await dashboard.register(evaluationRoutes);
    });
    await app.register(internalRoutes, { prefix: "/internal/v1" });
    const password = randomUUID();
    const email = "trial@example.test";
    await pool.query("INSERT INTO users (email,password_hash,email_verified_at) VALUES ($1,$2,now())", [email, await hashPassword(password)]);
    const login = await app.inject({ method: "POST", url: "/auth/login", payload: { email, password } });
    const headers = { cookie: `vigil_session=${login.cookies[0].value}` };
    const { rows: [a, b, c] } = await pool.query(
      "INSERT INTO servers (name,api_key_prefix,api_key_hash,workspace_id) SELECT name,'test',name,u.id FROM unnest(ARRAY['a','b','c']) name CROSS JOIN users u WHERE u.email=$1 RETURNING id", [email],
    );
    const start = { method: "POST" as const, url: "/experiments", payload: { server_id: a.id, scenario: "cpu" } };
    assert.equal((await app.inject(start)).statusCode, 401);
    assert.equal((await app.inject({ ...start, headers: { ...headers, origin: "https://unknown.invalid" } })).statusCode, 403);
    assert.equal((await app.inject({ url: "/internal/v1/experiments/active", headers })).statusCode, 401);
    const internal = { "x-vigil-internal-token": token };
    const starts = await Promise.all([
      app.inject({ ...start, headers }), app.inject({ ...start, url: "/internal/v1/experiments", headers: internal }),
    ]);
    assert.deepEqual(starts.map((r) => r.statusCode).sort(), [201, 409]);
    const active = (await app.inject({ url: "/experiments/active", headers })).json();
    assert.equal(active.length, 1);
    assert.equal(active[0].server_name, "a");
    const getSummary = async () => (await app.inject({ url: "/evaluations/summary", headers })).json();
    assert.equal((await getSummary()).experiment_count, 0);
    const end = { method: "POST" as const, url: `/experiments/${active[0].id}/end`, headers };
    const ended = await app.inject(end);
    assert.equal(ended.statusCode, 200);
    assert.deepEqual((await app.inject(end)).json(), ended.json());
    assert.deepEqual((await app.inject({ url: "/experiments/active", headers })).json(), []);

    // Historical overlapping windows, different servers and a metric without an alert.
    await pool.query("UPDATE experiments SET injected_at='2026-01-01T00:00Z', ended_at='2026-01-01T00:04Z'");
    await pool.query(`INSERT INTO experiments (server_id,scenario,injected_at,ended_at) VALUES
      ($1,'cpu','2026-01-01T00:01Z','2026-01-01T00:02Z'),
      ($2,'disk','2026-01-01T00:00Z','2026-01-01T00:04Z'),
      ($1,'agent_offline','2026-01-01T00:05Z','2026-01-01T00:07Z')`, [a.id, b.id]);
    await pool.query(`INSERT INTO incidents (server_id,method,metric,severity,detected_at,status) VALUES
      ($1,'ewma','cpu_pct','warning','2026-01-01T00:01:40Z','resolved'),
      ($1,'ewma','cpu_pct','warning','2026-01-01T00:01:10Z','resolved'),
      ($1,'ewma','disk_pct','warning','2026-01-01T00:01:00Z','resolved'),
      ($3,'ewma','cpu_pct','warning','2026-01-01T00:01:00Z','resolved'),
      ($2,'iforest','system','warning','2026-01-01T00:00:10Z','resolved'),
      ($1,'heartbeat',null,'critical','2026-01-01T00:06:10Z','resolved')`, [a.id, b.id, c.id]);
    const summary = await getSummary();
    assert.deepEqual((await app.inject({ url: "/internal/v1/evaluations/summary", headers: internal })).json(), summary);
    assert.equal(summary.experiment_count, 4);
    assert.equal(summary.methods.ewma.mean_detection_delay_s, 10);
    assert.equal(summary.methods.ewma.recall, 1 / 3);
    assert.equal(summary.methods.ewma.event_precision, 2 / 3);
    assert.equal(summary.methods.static.event_precision, null);
    assert.equal(summary.methods.iforest.detected_experiments, 1);
    assert.equal(summary.methods.heartbeat.eligible_experiments, 1);
    assert.equal(summary.methods.heartbeat.mean_detection_delay_s, 70);
    assert.deepEqual(summary.scenarios.find((row: { scenario: string }) => row.scenario === "agent_offline").methods,
      { static: null, ewma: null, iforest: null, heartbeat: 1 });
  } finally {
    await app.close();
    await pool.end();
    try { await db.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`); } finally { await db.end(); }
  }
});
