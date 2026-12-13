import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import Fastify from "fastify";
import pg from "pg";
import type { Rule } from "../src/alerts/rules.js";

test("Règles de détection et cycle de vie des alertes", async (t) => {
  const connectionString = process.env.VIGIL_TEST_DATABASE_URL;
  assert.ok(connectionString, "Définissez VIGIL_TEST_DATABASE_URL vers une base de test migrée.");
  const db = new pg.Client({ connectionString });
  await db.connect();
  const schema = "settings_test_" + randomUUID().replaceAll("-", "");
  await db.query(`CREATE SCHEMA ${schema}`);
  try {
    const url = new URL(connectionString);
    url.searchParams.set("options", `-c search_path=${schema}`);
    process.env.DATABASE_URL = url.toString();
    const { pool } = await import("../src/db.js");
    const { hashPassword, requireUser } = await import("../src/auth.js");
    const { authRoutes } = await import("../src/routes/auth.js");
    const { settingsRoutes } = await import("../src/routes/settings.js");
    const { runAlertCycle } = await import("../src/alerts/scheduler.js");
    const app = Fastify();
    try {
      for (const name of ["001_init", "002_indexes", "003_alerts", "004_auth", "005_workspaces", "006_email_verification", "013_metric_interval"]) {
        const sql = await readFile(new URL(`../../../infra/db/${name}.sql`, import.meta.url), "utf8");
        await pool.query(sql);
      }
      await app.register(authRoutes);
      await app.register((await import("../src/routes/ingest.js")).ingestRoutes);
      await app.register(async (dashboard) => {
        dashboard.addHook("onRequest", requireUser);
        await dashboard.register(settingsRoutes);
        await dashboard.register((await import("../src/routes/servers.js")).serverRoutes);
        await dashboard.register((await import("../src/routes/incidents.js")).incidentRoutes);
      });
      const email = "settings@example.test";
      const password = randomUUID();
      await pool.query("INSERT INTO users (email, password_hash, email_verified_at) VALUES ($1, $2, now())", [email, await hashPassword(password)]);
      const login = await app.inject({ method: "POST", url: "/auth/login", payload: { email, password } });
      assert.equal(login.statusCode, 200);
      const headers = { cookie: `vigil_session=${login.cookies[0].value}` };
      const route = "/settings/alert-rules";
      const list = async () => (await app.inject({ url: route, headers })).json<(Rule & { revision: string })[]>();
      const rules = await list();
      const cpu = rules.find((rule) => rule.metric === "cpu_pct");
      assert.ok(cpu);
      const edit = { threshold: 65.5, duration_s: 20, severity: "critical", revision: cpu.revision };
      const request = { method: "PUT" as const, url: `${route}/${cpu.id}`, payload: edit };

      await t.test("session, origine et valeurs sont contrôlées", async () => {
        assert.equal((await app.inject(request)).statusCode, 401);
        assert.equal((await app.inject({ ...request, headers: { ...headers, origin: "https://unrelated.invalid" } })).statusCode, 403);
        for (const invalid of [{ threshold: -1 }, { threshold: 101 }, { duration_s: 1.5 }, { duration_s: 0 }, { severity: "other" }]) {
          assert.equal((await app.inject({ ...request, headers, payload: { ...edit, ...invalid } })).statusCode, 400);
        }
        assert.deepEqual(await list(), rules);
      });

      const { rows: [server] } = await pool.query(
        "INSERT INTO servers (name, api_key_prefix, api_key_hash,workspace_id) SELECT 'settings','qa','qa',id FROM users WHERE email=$1 RETURNING id", [email],
      );
      await pool.query("INSERT INTO metrics (server_id, ts, cpu_pct) VALUES ($1, now(), 70), ($1, now() - interval '10 seconds', 70)", [server.id]);
      await runAlertCycle();
      assert.equal((await pool.query("SELECT id FROM incidents")).rowCount, 0);

      await t.test("enregistrement persistant et conflit entre deux éditions", async () => {
        const response = await app.inject({ ...request, headers });
        assert.equal(response.statusCode, 200, response.body);
        const saved = response.json();
        assert.equal(saved.name, "CPU > 65.5 %");
        assert.notEqual(saved.revision, cpu.revision);
        assert.equal((await app.inject({ ...request, headers, payload: { ...edit, threshold: 99 } })).statusCode, 409);
        const after = await list();
        assert.deepEqual(after.find((rule) => rule.id === cpu.id), saved);
        assert.deepEqual(after.filter((rule) => rule.id !== cpu.id), rules.filter((rule) => rule.id !== cpu.id));
      });

      await runAlertCycle();
      const { rows: [incident] } = await pool.query("SELECT metric, severity, message FROM incidents WHERE server_id = $1 AND status = 'open'", [server.id]);
      assert.equal(incident.metric, "cpu_pct");
      assert.equal(incident.severity, "critical");
      assert.match(incident.message, /CPU > 65\.5 %.*20 s/);
      await t.test("couverture réelle avec une cadence variable", async () => {
        await pool.query("UPDATE alert_rules SET duration_s=60 WHERE id=$1", [cpu.id]);
        for (const [cadence, ages, expected] of [
          [20, [1, 21, 41], 1],
          [20, [16, 36, 56], 1],
          [10, [1, 2, 3, 4, 5, 6], 0],
          [5, [1, 6, 11, 16, 21, 26], 0],
          [10, [1, 11, 21, 31, 41], 1],
        ] as const) {
          await pool.query("DELETE FROM incidents WHERE server_id=$1", [server.id]);
          await pool.query("DELETE FROM metrics WHERE server_id=$1", [server.id]);
          await pool.query(
            `INSERT INTO metrics (server_id, ts, cpu_pct, interval_s)
             SELECT $1, now() - age_s * interval '1 second', 70, $2 FROM unnest($3::int[]) AS age_s`,
            [server.id, cadence, ages],
          );
          await runAlertCycle();
          assert.equal((await pool.query("SELECT id FROM incidents WHERE server_id=$1 AND metric='cpu_pct'", [server.id])).rowCount, expected);
        }
      });

      await t.test("Heartbeat : interruption, incident unique et reprise de la collecte", async () => {
        const created = await app.inject({ method: "POST", url: "/servers", headers, payload: { name: "worker" } });
        assert.equal(created.statusCode, 201);
        const worker = created.json<{ id: string; api_key: string }>();
        const send = (ts: Date) => app.inject({
          method: "POST", url: "/ingest", headers: { "x-api-key": worker.api_key },
          payload: { ts, cpu_pct: 25, ram_pct: 40, disk_pct: 30 },
        });
        const summary = async () => {
          const response = await app.inject({ url: "/servers", headers });
          const item = response.json<{
            id: string; status: string; open_incidents: number;
            priority_incident: { id: string; severity: string } | null;
          }[]>().find(row => row.id === worker.id);
          assert.ok(item);
          return item;
        };
        assert.equal((await send(new Date(Date.now() - 90_000))).statusCode, 202);
        const online = await summary();
        assert.equal(online.status, "online");
        assert.equal(online.open_incidents, 0);
        assert.equal(online.priority_incident, null);
        await pool.query("UPDATE servers SET last_seen_at = now() - interval '90 seconds' WHERE id=$1", [worker.id]);
        await runAlertCycle();
        await runAlertCycle();
        assert.equal((await summary()).status, "offline");
        const open = await app.inject({ url: "/incidents?status=open", headers });
        const alerts = open.json<{ id: string; server_id: string; method: string }[]>().filter(row => row.server_id === worker.id);
        assert.equal(alerts.length, 1);
        assert.equal(alerts[0].method, "heartbeat");
        await pool.query(
          "INSERT INTO incidents (server_id, method, metric, severity) VALUES ($1, 'ewma', 'cpu_pct', 'warning')",
          [worker.id],
        );
        const offline = await summary();
        assert.equal(offline.open_incidents, 2);
        assert.equal(offline.priority_incident?.id, alerts[0].id);
        assert.equal(offline.priority_incident?.severity, "critical");

        assert.equal((await send(new Date())).statusCode, 202);
        await runAlertCycle();
        const recovered = await summary();
        assert.equal(recovered.status, "online");
        assert.equal(recovered.open_incidents, 1);
        assert.equal(recovered.priority_incident?.severity, "warning");
        const detail = await app.inject({ url: `/incidents/${alerts[0].id}`, headers });
        assert.equal(detail.statusCode, 200);
        assert.equal(detail.json().incident.status, "resolved");
        assert.ok(detail.json().incident.resolved_at);
        for (const range of ["1h", "6h", "24h", "7d"]) {
          const history = await app.inject({ url: `/servers/${worker.id}/metrics?range=${range}`, headers });
          assert.equal(history.statusCode, 200);
          assert.equal(history.json().range, range);
          assert.ok(history.json().points.length > 0);
        }
      });
    } finally {
      await app.close();
      await pool.end();
    }
  } finally {
    try {
      await db.query(`DROP SCHEMA ${schema} CASCADE`);
    } finally {
      await db.end();
    }
  }
});
