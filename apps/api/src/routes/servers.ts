import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { pool } from "../db.js";
import { registerServer } from "../register-server.js";

const SERVER_FIELDS = `s.id, s.name, host(s.ip) AS ip, s.os, s.last_seen_at, s.revoked_at,
  CASE WHEN s.revoked_at IS NOT NULL THEN 'revoked'
       WHEN s.last_seen_at > now() - interval '1 minute' THEN 'online'
       ELSE 'offline' END AS status`;

const RANGES = {
  "1h": { window: "1 hour", bucket: "10 seconds", bucketS: 10 },
  "6h": { window: "6 hours", bucket: "1 minute", bucketS: 60 },
  "24h": { window: "24 hours", bucket: "5 minutes", bucketS: 300 },
  "7d": { window: "7 days", bucket: "30 minutes", bucketS: 1800 },
} as const;

const Params = z.object({ id: z.string().uuid() });
const NewServer = z.strictObject({
  name: z.string().trim().min(1),
  ip: z.union([z.ipv4(), z.ipv6()]).nullish(),
  os: z.string().trim().nullish(),
});
const ListQuery = z.object({ include_revoked: z.enum(["true", "false"]).optional() });
const Query = z.object({
  range: z.enum(["1h", "6h", "24h", "7d"]).default("1h"),
});

export async function serverRoutes(app: FastifyInstance) {
  app.post("/servers", { config: { allowWorkspaceAdmin: true } }, async (req, reply) => {
    const body = NewServer.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: "invalid_server" });
    const { name, ip, os } = body.data;
    const server = await registerServer(req.workspaceId, name, ip, os || null);
    if (!server) return reply.code(409).send({ error: "server_name_taken" });
    return reply.code(201).send(server);
  });

  app.post("/servers/:id/revoke", { config: { allowWorkspaceAdmin: true } }, async (req, reply) => {
    const params = Params.safeParse(req.params);
    if (!params.success) return reply.code(400).send({ error: "invalid_request" });
    const { rowCount } = await pool.query(
      "UPDATE servers SET revoked_at = COALESCE(revoked_at, now()) WHERE id = $1 AND workspace_id = $2",
      [params.data.id, req.workspaceId],
    );
    if (!rowCount) return reply.code(404).send({ error: "server_not_found" });
    return reply.code(204).send();
  });

  app.delete("/servers/:id", async (req, reply) => {
    const params = Params.safeParse(req.params);
    if (!params.success) return reply.code(400).send({ error: "invalid_request" });
    // Les clés étrangères suppriment aussi les mesures, incidents et expériences du serveur.
    const { rowCount } = await pool.query("DELETE FROM servers WHERE id = $1 AND workspace_id = $2", [params.data.id, req.workspaceId]);
    if (!rowCount) return reply.code(404).send({ error: "server_not_found" });
    return reply.code(204).send();
  });

  app.get("/servers", async (req, reply) => {
    const query = ListQuery.safeParse(req.query);
    if (!query.success) return reply.code(400).send({ error: "invalid_request" });
    const { rows } = await pool.query(`
      SELECT ${SERVER_FIELDS},
             m.ts AS metric_ts, m.cpu_pct, m.ram_pct, m.disk_pct, m.load1,
             m.net_rx_bps, m.net_tx_bps, coalesce(priority.total, 0) AS open_incidents,
             priority.id AS incident_id, priority.severity, priority.message,
             ARRAY(SELECT cpu_pct FROM metrics WHERE server_id=s.id ORDER BY ts DESC LIMIT 24) AS cpu_history
      FROM servers s
      LEFT JOIN LATERAL (
        SELECT * FROM metrics WHERE server_id = s.id ORDER BY ts DESC LIMIT 1
      ) m ON true
      LEFT JOIN LATERAL (
        SELECT id, severity, message, (count(*) OVER ())::int AS total
        FROM incidents WHERE server_id = s.id AND status <> 'resolved'
        ORDER BY CASE severity WHEN 'critical' THEN 0 WHEN 'warning' THEN 1 ELSE 2 END,
                 detected_at DESC, id
        LIMIT 1
      ) priority ON true
      WHERE s.workspace_id = $2 AND (s.revoked_at IS NULL OR $1::boolean)
      ORDER BY s.name
    `, [query.data.include_revoked === "true", req.workspaceId]);

    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      ip: r.ip,
      os: r.os,
      status: r.status,
      revoked_at: r.revoked_at,
      last_seen_at: r.last_seen_at,
      open_incidents: r.open_incidents,
      cpu_history: r.cpu_history.reverse(),
      priority_incident: r.incident_id
        ? { id: r.incident_id, severity: r.severity, message: r.message }
        : null,
      latest: r.metric_ts
        ? {
            ts: r.metric_ts,
            cpu_pct: r.cpu_pct,
            ram_pct: r.ram_pct,
            disk_pct: r.disk_pct,
            load1: r.load1,
            net_rx_bps: r.net_rx_bps === null ? null : Number(r.net_rx_bps),
            net_tx_bps: r.net_tx_bps === null ? null : Number(r.net_tx_bps),
          }
        : null,
    }));
  });

  app.get("/servers/:id/metrics", async (req, reply) => {
    const params = Params.safeParse(req.params);
    const query = Query.safeParse(req.query);
    if (!params.success || !query.success) {
      return reply.code(400).send({ error: "invalid_request" });
    }
    const { id } = params.data;
    const range = RANGES[query.data.range];

    const server = await pool.query(
      `SELECT ${SERVER_FIELDS} FROM servers s WHERE s.id = $1 AND s.workspace_id = $2`,
      [id, req.workspaceId],
    );
    if (server.rows.length === 0) {
      return reply.code(404).send({ error: "server_not_found" });
    }

    const { rows } = await pool.query(
      `SELECT date_bin($3::interval, ts, TIMESTAMPTZ '2000-01-01') AS ts,
              avg(cpu_pct)::float8     AS cpu_pct,
              avg(ram_pct)::float8     AS ram_pct,
              avg(disk_pct)::float8    AS disk_pct,
              avg(load1)::float8       AS load1,
              avg(net_rx_bps)::float8  AS net_rx_bps,
              avg(net_tx_bps)::float8  AS net_tx_bps,
              max(interval_s) AS interval_s
       FROM metrics
       WHERE server_id = $1 AND ts BETWEEN now() - $2::interval AND now()
       GROUP BY 1
       ORDER BY 1`,
      [id, range.window, range.bucket],
    );

    return {
      server: server.rows[0],
      range: query.data.range,
      bucket_s: range.bucketS,
      points: rows,
    };
  });
}
