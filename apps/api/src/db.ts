import pg from "pg";
import { config } from "./config.js";
import { postgresUrl } from "./postgres.js";

export const pool = new pg.Pool({
  connectionString: postgresUrl(config.DATABASE_URL),
  max: 10,
});
