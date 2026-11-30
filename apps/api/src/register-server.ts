import { generateApiKey } from "./apiKey.js";
import { pool } from "./db.js";

export async function registerServer(workspaceId: string, name: string, ip?: string | null, os?: string | null) {
  const { key, prefix, hash } = generateApiKey();
  const { rows } = await pool.query<{ id: string; name: string }>(
    `INSERT INTO servers (name, ip, os, api_key_prefix, api_key_hash, workspace_id)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (workspace_id, name) DO NOTHING RETURNING id, name`,
    [name, ip ?? null, os ?? null, prefix, hash, workspaceId],
  );
  return rows.length ? { ...rows[0], api_key: key } : null;
}
