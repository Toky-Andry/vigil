import type { FastifyInstance } from "fastify";
import { z } from "zod";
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
  const preference = z.strictObject({ mode: z.enum(["off", "critical", "all"]), recovery: z.boolean() });
  app.get("/settings/notifications", async req => {
    const { rows } = await pool.query(
      "SELECT mode,recovery FROM incident_subscriptions WHERE workspace_id=$1 AND user_id=$2",
      [req.workspaceId, req.user.id],
    );
    return { email: req.user.email, ...(rows[0] ?? { mode: "off", recovery: true }) };
  });

  app.put("/settings/notifications", { config: { ownNotificationPreferences: true } }, async (req, reply) => {
    const parsed = preference.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_preferences" });
    const ids = [req.workspaceId, req.user.id];
    if (parsed.data.mode === "off") {
      await pool.query("DELETE FROM incident_subscriptions WHERE workspace_id=$1 AND user_id=$2", ids);
    } else {
      await pool.query(`INSERT INTO incident_subscriptions(workspace_id,user_id,mode,recovery) VALUES ($1,$2,$3,$4)
        ON CONFLICT (workspace_id,user_id) DO UPDATE SET mode=excluded.mode,recovery=excluded.recovery`,
        [...ids, parsed.data.mode, parsed.data.recovery]);
    }
    return { email: req.user.email, ...parsed.data };
  });

  app.get("/settings/alert-rules", async (req) => {
    const { rows } = await pool.query<AlertRuleRow>(
      `SELECT id, name, metric, operator, threshold, duration_s, severity, xmin::text AS revision
       FROM alert_rules
       WHERE enabled AND workspace_id = $1
       ORDER BY metric, threshold`, [req.workspaceId],
    );

    return rows;
  });

  app.put("/settings/alert-rules/:id", { config: { allowWorkspaceAdmin: true } }, async (req, reply) => {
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
         AND r.xmin::text = $5 AND r.workspace_id = $6
       RETURNING r.id, r.name, r.metric, r.operator, r.threshold, r.duration_s, r.severity, r.xmin::text AS revision`,
      [params.data.id, Math.fround(threshold), duration_s, severity, revision, req.workspaceId],
    );
    if (!rows.length) return reply.code(409).send({ error: "rule_changed_or_unavailable" });
    return rows[0];
  });
}
