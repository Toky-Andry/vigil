import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import pg from "pg";
import type { NewIncident } from "../src/alerts/incidents.js";
import type { Rule } from "../src/alerts/rules.js";

type Trace = {
  seeds: number[]; warmup: number; servers: string[];
  windows: { scenario: string; start: string; end: string }[];
  ticks: { time: string;
    samples: { server_id: string; cpu_pct: number; ram_pct: number; disk_pct: number; load1: number; net_rx_bps: number; net_tx_bps: number }[];
    events: { server_id: string; open: boolean; method: NewIncident["method"]; metric: string; message: string }[];
  }[];
};

const anomaly = new URL("../../../services/anomaly/", import.meta.url);
const python = new URL(process.platform === "win32" ? ".venv/Scripts/python.exe" : ".venv/bin/python", anomaly);
const trace: Trace = JSON.parse(execFileSync(fileURLToPath(python), [fileURLToPath(new URL("replay.py", anomaly))], {
  encoding: "utf8", maxBuffer: 8 * 1024 * 1024,
  env: { ...process.env, LOG_LEVEL: "WARNING", VIGIL_INTERNAL_TOKEN: "" },
}));
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
const schema = "vigil_replay_" + randomUUID().replaceAll("-", "");
try {
  const owners = await db.query("SELECT id FROM users WHERE $1::text IS NULL OR lower(email)=lower($1) ORDER BY created_at,id LIMIT 2", [process.argv[2] ?? null]);
  if (owners.rows.length !== 1) throw new Error("Choisissez le propriétaire : npm run experiment:replay -- adresse@example.com");
  const rules = await db.query<Rule>("SELECT * FROM alert_rules WHERE enabled AND workspace_id=$1 ORDER BY metric", [owners.rows[0].id]);
  await db.query(`CREATE SCHEMA ${schema}`);
  try {
    const url = new URL(process.env.DATABASE_URL!);
    url.searchParams.set("options", `-c search_path=${schema},pg_catalog`);
    process.env.DATABASE_URL = url.toString();
    // Import after setting the isolated search_path. The live API uses a separate pool.
    const { pool } = await import("../src/db.js");
    try {
      await pool.query("CREATE TABLE replay_clock (t timestamptz NOT NULL)");
      await pool.query("INSERT INTO replay_clock VALUES ($1)", [trace.ticks[0].time]);
      // Give the production SQL and incident defaults the same virtual clock.
      await pool.query(`CREATE FUNCTION ${schema}.now() RETURNS timestamptz LANGUAGE sql STABLE
        AS 'SELECT t FROM ${schema}.replay_clock'`);
      for (const migration of ["001_init", "003_alerts", "004_auth", "005_workspaces", "013_metric_interval"]) {
        const sql = await readFile(new URL(`../../../infra/db/${migration}.sql`, import.meta.url), "utf8");
        await pool.query(sql);
      }
      const { rows: [owner] } = await pool.query("INSERT INTO users (email,password_hash) VALUES ('replay@example.test','disabled') RETURNING id");
      await pool.query("DELETE FROM alert_rules");
      for (const rule of rules.rows) {
        await pool.query("INSERT INTO alert_rules (name, metric, operator, threshold, duration_s, severity,workspace_id) VALUES ($1,$2,$3,$4,$5,$6,$7)",
          [rule.name, rule.metric, rule.operator, rule.threshold, rule.duration_s, rule.severity, owner.id]);
      }
      for (const [index, server] of trace.servers.entries()) {
        await pool.query("INSERT INTO servers (id,name,api_key_prefix,api_key_hash,workspace_id) VALUES ($1,$2,'simulation','simulation',$3)", [server, `Simulation ${trace.seeds[index]}`, owner.id]);
        for (const window of trace.windows) {
          await pool.query("INSERT INTO experiments (server_id,scenario,injected_at,ended_at) VALUES ($1,$2,$3,$4)", [server, window.scenario, window.start, window.end]);
        }
      }
      const { runAlertCycle } = await import("../src/alerts/scheduler.js");
      const { openIncident, resolveIncident } = await import("../src/alerts/incidents.js");
      for (const tick of trace.ticks) {
        await pool.query("UPDATE replay_clock SET t=$1", [tick.time]);
        for (const row of tick.samples) {
          await pool.query(`INSERT INTO metrics
            (server_id, ts, cpu_pct, ram_pct, disk_pct, load1, net_rx_bps, net_tx_bps, interval_s)
            VALUES ($1,$2,$3,$4,$5,$6,$7,$8,10)`,
            [row.server_id, tick.time, row.cpu_pct, row.ram_pct, row.disk_pct, row.load1, row.net_rx_bps, row.net_tx_bps]);
          await pool.query("UPDATE servers SET last_seen_at=$2 WHERE id=$1", [row.server_id, tick.time]);
        }
        for (const event of tick.events) {
          if (event.open) await openIncident({ serverId: event.server_id, method: event.method, metric: event.metric, message: event.message, severity: "warning" });
          else await resolveIncident(event.server_id, event.method, event.metric);
        }
        await runAlertCycle();
      }
      const { evaluationSummary } = await import("../src/routes/evaluation.js");
      const summary = await evaluationSummary(owner.id);
      const { rows: recoveries } = await pool.query(`
        SELECT method, count(*)::int AS opened,
               count(*) FILTER (WHERE status='resolved' AND resolved_at IS NOT NULL)::int AS resolved
        FROM incidents GROUP BY method ORDER BY method`);
      console.log(JSON.stringify({ source: "simulation", seeds: trace.seeds, warmup_points: trace.warmup,
        recoveries,
        rules: rules.rows.map(({ metric, operator, threshold, duration_s }) => ({ metric, operator, threshold, duration_s })),
        ...summary }, null, 2));
    } finally {
      await pool.end();
    }
  } finally {
    await db.query(`DROP SCHEMA ${schema} CASCADE`);
  }
} finally {
  await db.end();
}
