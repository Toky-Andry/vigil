import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { corsOrigins } from "../config.js";
import { pool } from "../db.js";

type AlertRuleRow = {
  id: string;
  name: string;
  metric: string;
  operator: string;
  threshold: number;
  duration_s: number;
  severity: "info" | "warning" | "critical";
  revision: string;
};

const RuleId = z.object({ id: z.uuid() });
const RuleEdit = z.strictObject({
  threshold: z.number().min(0).max(100),
  duration_s: z.int32().positive(),
  severity: z.enum(["info", "warning", "critical"]),
  revision: z.string().regex(/^\d{1,10}$/),
});

export async function settingsRoutes(app: FastifyInstance) {
  app.get("/settings/alert-rules", async () => {
    const { rows } = await pool.query<AlertRuleRow>(
      `SELECT id, name, metric, operator, threshold, duration_s, severity, xmin::text AS revision
       FROM alert_rules
       WHERE enabled = true
       ORDER BY metric, threshold`,
    );

    return rows;
  });

  app.put("/settings/alert-rules/:id", async (req, reply) => {
    if (req.headers.origin && !corsOrigins.includes(req.headers.origin)) {
      return reply.code(403).send({ error: "origin_not_allowed" });
    }
    const params = RuleId.safeParse(req.params);
    const edit = RuleEdit.safeParse(req.body);
    if (!params.success || !edit.success) return reply.code(400).send({ error: "invalid_rule" });

    const { threshold, duration_s, severity, revision } = edit.data;
    // Mettre à jour les libellés générés avec le seuil, tout en conservant les noms personnalisés.
    const { rows } = await pool.query<AlertRuleRow>(
      `UPDATE alert_rules AS r
       SET threshold = $2, duration_s = $3, severity = $4,
           name = CASE WHEN r.name = concat(m.label, ' ', r.operator, ' ', r.threshold, ' %')
                       THEN concat(m.label, ' ', r.operator, ' ', $2::real, ' %')
                       ELSE r.name END
       FROM (VALUES ('cpu_pct', 'CPU'), ('ram_pct', 'RAM'), ('disk_pct', 'Disque')) AS m(metric, label)
       WHERE r.id = $1 AND r.enabled AND r.metric = m.metric AND r.operator IN ('>', '<')
         AND r.xmin::text = $5
       RETURNING r.id, r.name, r.metric, r.operator, r.threshold, r.duration_s, r.severity, r.xmin::text AS revision`,
      [params.data.id, Math.fround(threshold), duration_s, severity, revision],
    );
    if (!rows.length) return reply.code(409).send({ error: "rule_changed_or_unavailable" });
    return rows[0];
  });
}
