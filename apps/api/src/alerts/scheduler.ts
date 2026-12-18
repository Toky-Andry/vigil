import { config } from "../config.js";
import { pool } from "../db.js";
import { evaluateHeartbeat } from "./heartbeat.js";
import { loadRules } from "./rules.js";
import { evaluateStatic } from "./static.js";

const EVAL_INTERVAL_MS = 10_000;
const PURGE_INTERVAL_MS = 24 * 60 * 60 * 1000;

type Logger = { error: (err: unknown, msg: string) => void; info?: (obj: unknown, msg: string) => void };

async function purgeOldMetrics(log: Logger): Promise<void> {
  try {
    const days = config.VIGIL_METRICS_RETENTION_DAYS;
    await pool.query(`DELETE FROM incident_emails e USING incidents i
      WHERE e.incident_id=i.id AND coalesce(i.resolved_at, i.detected_at) < now()-interval '1 day'
        AND (i.status='resolved' OR NOT e.opened_sent)`);
    const { rowCount } = await pool.query(
      "DELETE FROM metrics WHERE ts < now() - make_interval(days => $1)",
      [days],
    );
    const message = `purged ${rowCount ?? 0} metrics older than ${days} days`;
    if (log.info) log.info({ deleted: rowCount ?? 0, days }, "metrics retention purge");
    else console.log(message);
  } catch (err) {
    log.error(err, "metrics retention purge failed");
  }
}

export async function runAlertCycle(): Promise<void> {
  for (const rule of await loadRules()) await evaluateStatic(rule);
  await evaluateHeartbeat();
}

export function startAlertEngine(log: Logger): () => void {
  let running = false; // évite deux cycles qui se chevauchent
  const timer = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      await runAlertCycle();
    } catch (err) {
      log.error(err, "alert evaluation failed");
    } finally {
      running = false;
    }
  }, EVAL_INTERVAL_MS);

  void purgeOldMetrics(log);
  const purgeTimer = setInterval(() => {
    void purgeOldMetrics(log);
  }, PURGE_INTERVAL_MS);

  return () => {
    clearInterval(timer);
    clearInterval(purgeTimer);
  };
}
