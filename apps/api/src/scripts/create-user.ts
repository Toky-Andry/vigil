import { adminCredentials, hashPassword } from "../auth.js";
import { pool } from "../db.js";

const [email] = process.argv.slice(2);
const credentials = adminCredentials.safeParse({ email, password: process.env.VIGIL_ADMIN_PASSWORD });

if (!credentials.success) {
  console.error("Indiquez un e-mail valide et un mot de passe de 12 à 256 caractères dans VIGIL_ADMIN_PASSWORD.");
  process.exit(1);
}

const hash = await hashPassword(credentials.data.password);
try {
  const { rows } = await pool.query<{ id: string; email: string }>(
    "INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id, email",
    [credentials.data.email, hash],
  );
  console.log(`Utilisateur créé : ${rows[0].email} (${rows[0].id})`);
} catch (error: unknown) {
  if (typeof error === "object" && error !== null && "code" in error && error.code === "23505") {
    console.error("Cet e-mail existe déjà.");
    process.exitCode = 1;
  } else {
    throw error;
  }
} finally {
  await pool.end();
}
