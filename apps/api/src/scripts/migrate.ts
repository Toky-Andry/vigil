import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { migrationFiles } from "./migration-files.js";
import { validDatabaseUrl } from "../guards.js";
import { postgresUrl } from "../postgres.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..");
const MIGRATIONS_DIR = path.join(ROOT, "infra", "db");

function databaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL is required");
    process.exit(1);
  }
  if (process.env.NODE_ENV === "production" && !validDatabaseUrl(url)) {
    throw new Error("Configuration PostgreSQL de production invalide");
  }
  return url;
}

async function main() {
  const args = process.argv.slice(2);
  const baseline = args[0] === "--baseline";
  const files = migrationFiles(fs.readdirSync(MIGRATIONS_DIR).filter(name => name.endsWith(".sql")).sort(), args);
  const client = new pg.Client({ connectionString: postgresUrl(databaseUrl()) });
  await client.connect();

  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        filename TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);

    const applied = new Set<string>(
      (await client.query<{ filename: string }>("SELECT filename FROM schema_migrations")).rows.map(
        (row) => row.filename,
      ),
    );

    let appliedCount = 0;
    let skippedCount = 0;
    let baselinedCount = 0;

    for (const file of files) {
      if (applied.has(file)) {
        console.log(`[skip] ${file} déjà appliquée`);
        skippedCount += 1;
        continue;
      }

      const fullPath = path.join(MIGRATIONS_DIR, file);
      const sql = fs.readFileSync(fullPath, "utf8");

      if (baseline) {
        await client.query("INSERT INTO schema_migrations (filename) VALUES ($1)", [file]);
        console.log(`[baseline] ${file} marquée comme appliquée`);
        baselinedCount += 1;
        continue;
      }

      console.log(`[apply] ${file}`);
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query("INSERT INTO schema_migrations (filename) VALUES ($1)", [file]);
        await client.query("COMMIT");
        appliedCount += 1;
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      }
    }

    console.log(
      `Migrations terminées : ${appliedCount} appliquée(s), ${skippedCount} déjà à jour, ${baselinedCount} marquée(s) en baseline.`,
    );
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
