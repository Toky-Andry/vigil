import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { pool } from "../db.js";
import { hashKey } from "../apiKey.js";
import { publish } from "../events/bus.js";
import { checkRateLimit } from "../rate-limit.js";

const Body = z.object({
  interval_s: z.number().min(2).max(2_147_483.647).default(10),
  ts: z.coerce.date().optional(),
  cpu_pct: z.number().min(0).max(100),
  ram_pct: z.number().min(0).max(100),
  disk_pct: z.number().min(0).max(100),
  load1: z.number().min(0).optional(),
  net_rx_bps: z.number().int().min(0).optional(),
  net_tx_bps: z.number().int().min(0).optional(),
});

const MAX_CLOCK_SKEW_MS = 10 * 60 * 1000;

function extractKey(headers: Record<string, unknown>): string | null {
  const direct = headers["x-api-key"];
  if (typeof direct === "string" && direct.length > 0) return direct;
  const auth = headers["authorization"];
  if (typeof auth === "string" && auth.startsWith("Bearer ")) {
    return auth.slice(7);
  }
  return null;
}

export async function ingestRoutes(app: FastifyInstance) {
  app.post("/ingest", async (req, reply) => {
    // Une clé agent valide peut sinon remplir la base sans limite.
    const ipLimit = checkRateLimit(`ingest-ip:${req.ip}`, 600, 60_000);
    if (!ipLimit.allowed) {
      return reply.header("retry-after", String(ipLimit.retryAfter)).code(429).send({ error: "rate_limited" });
    }
    const key = extractKey(req.headers);
    if (!key) return reply.code(401).send({ error: "missing_api_key" });

    const keyHash = hashKey(key);
    const { rows } = await pool.query(
      "SELECT id FROM servers WHERE api_key_hash = $1 AND revoked_at IS NULL",
      [keyHash],
    );
    if (rows.length === 0) {
      return reply.code(401).send({ error: "invalid_api_key" });
    }
    const serverId: string = rows[0].id;
    const serverLimit = checkRateLimit(`ingest-server:${serverId}`, 120, 60_000);
    if (!serverLimit.allowed) {
      return reply.header("retry-after", String(serverLimit.retryAfter)).code(429).send({ error: "rate_limited" });
    }

    const parsed = Body.safeParse(req.body);
    if (!parsed.success) {
      return reply
        .code(400)
        .send({ error: "invalid_body", details: parsed.error.issues });
    }
    const m = parsed.data;
    const ts = m.ts ?? new Date();
    if (Math.abs(ts.getTime() - Date.now()) > MAX_CLOCK_SKEW_MS) {
      return reply.code(400).send({ error: "timestamp_out_of_range" });
    }

    // La révocation et l'ingestion se sérialisent sur le même serveur.
    // Un doublon reste acquitté, sans renouveler le signal de présence.
    const accepted = await pool.query<{ workspace_id: string; inserted: boolean }>(
      `WITH active AS (
         SELECT id, workspace_id FROM servers
         WHERE id = $1 AND api_key_hash = $10 AND revoked_at IS NULL
         FOR UPDATE
       ), recorded AS (
         INSERT INTO metrics
         (server_id, ts, cpu_pct, ram_pct, disk_pct, load1, net_rx_bps, net_tx_bps, interval_s)
         SELECT id, $2, $3, $4, $5, $6, $7, $8, $9 FROM active
         ON CONFLICT (server_id, ts) DO NOTHING
         RETURNING server_id
       ), refreshed AS (
         UPDATE servers SET last_seen_at = GREATEST(now(), last_seen_at)
         FROM recorded WHERE servers.id = recorded.server_id
         RETURNING servers.id
       )
       SELECT workspace_id, EXISTS (SELECT 1 FROM refreshed) AS inserted FROM active`,
      [serverId, ts, m.cpu_pct, m.ram_pct, m.disk_pct,
       m.load1 ?? null, m.net_rx_bps ?? null, m.net_tx_bps ?? null, m.interval_s, keyHash],
    );
    if (!accepted.rowCount) return reply.code(401).send({ error: "invalid_api_key" });
    const result = accepted.rows[0];
    if (result.inserted) publish({ type: "metric", server_id: serverId }, result.workspace_id);
    return reply.code(202).send({ ok: true });
  });
}
