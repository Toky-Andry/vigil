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
  const rules = await db.query<Rule>("SELECT * FROM alert_rules WHERE enabled ORDER BY metric");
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
      for (const migration of ["001_init", "003_alerts"]) {
        const sql = await readFile(new URL(`../../../infra/db/${migration}.sql`, import.meta.url), "utf8");
        await pool.query(sql);
      }
      await pool.query("DELETE FROM alert_rules");
      for (const rule of rules.rows) {
        await pool.query("INSERT INTO alert_rules (name, metric, operator, threshold, duration_s, severity) VALUES ($1,$2,$3,$4,$5,$6)",
          [rule.name, rule.metric, rule.operator, rule.threshold, rule.duration_s, rule.severity]);
      }
      for (const [index, server] of trace.servers.entries()) {
        await pool.query("INSERT INTO servers (id,name,api_key_prefix,api_key_hash) VALUES ($1,$2,'simulation','simulation')", [server, `Simulation ${trace.seeds[index]}`]);
        for (const window of trace.windows) {
          await pool.query("INSERT INTO experiments (server_id,scenario,injected_at,ended_at) VALUES ($1,$2,$3,$4)", [server, window.scenario, window.start, window.end]);
        }
      }
      const { runAlertCycle } = await import("../src/alerts/scheduler.js");
      const { openIncident, resolveIncident } = await import("../src/alerts/incidents.js");
      for (const tick of trace.ticks) {
        await pool.query("UPDATE replay_clock SET t=$1", [tick.time]);
        for (const row of tick.samples) {
          await pool.query("INSERT INTO metrics VALUES ($1,$2,$3,$4,$5,$6,$7,$8)",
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
      const summary = await evaluationSummary();
      console.log(JSON.stringify({ source: "simulation", seeds: trace.seeds, warmup_points: trace.warmup,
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
