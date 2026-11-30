import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { pool } from "../db.js";

const Experiment = z.object({
  server_id: z.uuid(),
  scenario: z.enum(["cpu", "memory", "disk", "agent_offline", "other"]),
});

export async function experimentRoutes(app: FastifyInstance) {
  app.get("/experiments/active", async () => {
    const { rows } = await pool.query(
      `SELECT e.id, e.server_id, s.name AS server_name, e.scenario, e.injected_at
       FROM experiments e JOIN servers s ON s.id = e.server_id
       WHERE e.ended_at IS NULL ORDER BY e.injected_at, e.id`,
    );
    return rows;
  });

  app.post("/experiments", async (req, reply) => {
    const parsed = Experiment.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_body" });
    const { server_id, scenario } = parsed.data;
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const server = await client.query("SELECT id FROM servers WHERE id = $1 AND revoked_at IS NULL FOR UPDATE", [server_id]);
      if (!server.rowCount) {
        await client.query("ROLLBACK");
        return reply.code(404).send({ error: "server_unavailable" });
      }
      const { rows } = await client.query(
        `INSERT INTO experiments (server_id, scenario, injected_at)
         SELECT $1, $2, clock_timestamp()
         WHERE NOT EXISTS (SELECT 1 FROM experiments WHERE server_id = $1 AND ended_at IS NULL)
         RETURNING id, server_id, scenario, injected_at`,
        [server_id, scenario],
      );
      await client.query("COMMIT");
      if (!rows.length) return reply.code(409).send({ error: "experiment_already_active" });
      return reply.code(201).send(rows[0]);
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  });

  app.post("/experiments/:id/end", async (req, reply) => {
    const params = z.object({ id: z.uuid() }).safeParse(req.params);
    if (!params.success) return reply.code(400).send({ error: "invalid_request" });
    const { rows } = await pool.query(
      `UPDATE experiments SET ended_at = COALESCE(ended_at, clock_timestamp()) WHERE id = $1
       RETURNING id, server_id, scenario, injected_at, ended_at`, [params.data.id],
    );
    if (!rows.length) return reply.code(404).send({ error: "experiment_not_found" });
    return rows[0];
  });
}
