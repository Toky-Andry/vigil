import { pool } from "../db.js";
import { openIncident, resolveIncident } from "./incidents.js";
import type { Rule } from "./rules.js";

const MIN_COVERAGE = 0.8; // part minimale de mesures attendues dans la fenêtre

type Row = { id: string; n: number; n_hit: number; avg_value: number; covered_s: number };

async function windowStats(rule: Rule): Promise<Row[]> {
  // rule.metric et rule.operator ont été validés par la liste blanche (rules.ts)
  const { rows } = await pool.query(
    `WITH samples AS (
       SELECT s.id, m.${rule.metric} AS value, m.interval_s,
              m.ts - lag(m.ts)
                OVER (PARTITION BY s.id ORDER BY m.ts) AS gap
       FROM servers s JOIN metrics m ON m.server_id = s.id
       WHERE s.workspace_id = $3 AND s.revoked_at IS NULL
         AND m.ts BETWEEN now() - make_interval(secs => $2) AND now()
     )
     SELECT id, count(*)::int AS n,
            count(*) FILTER (WHERE value ${rule.operator} $1)::int AS n_hit,
            avg(value)::float8 AS avg_value,
            sum(least(interval_s, coalesce(extract(epoch FROM gap), interval_s)))::float8 AS covered_s
     FROM samples GROUP BY id`,
    [rule.threshold, rule.duration_s, rule.workspace_id],
  );
  return rows;
}

export async function evaluateStatic(rule: Rule): Promise<void> {
  for (const r of await windowStats(rule)) {
    const triggered = r.covered_s >= rule.duration_s * MIN_COVERAGE && r.n_hit === r.n;
    if (triggered) {
      await openIncident({
        serverId: r.id,
        method: "static",
        metric: rule.metric,
        severity: rule.severity,
        message: `${rule.name} : ${r.avg_value.toFixed(1)} % en moyenne sur ${rule.duration_s} s`,
      });
    } else if (r.n_hit === 0) {
      await resolveIncident(r.id, "static", rule.metric);
    }
  }
}
