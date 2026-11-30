import { generateApiKey } from "./apiKey.js";
import { pool } from "./db.js";

export async function registerServer(name: string, ip?: string | null, os?: string | null) {
  const { key, prefix, hash } = generateApiKey();
  const { rows } = await pool.query<{ id: string; name: string }>(
    `INSERT INTO servers (name, ip, os, api_key_prefix, api_key_hash)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (name) DO NOTHING RETURNING id, name`,
    [name, ip ?? null, os ?? null, prefix, hash],
  );
  return rows.length ? { ...rows[0], api_key: key } : null;
}
