import { pool } from "../db.js";
import { registerServer } from "../register-server.js";

const [name, ip, os, ownerEmail] = process.argv.slice(2);
if (!name) {
  console.error("Usage: npm run server:create -- <nom> [ip] [os] [e-mail du propriétaire]");
  process.exit(1);
}

try {
  const { rows } = await pool.query("SELECT id FROM users WHERE ($1::text IS NULL OR lower(email)=lower($1)) LIMIT 2", [ownerEmail ?? null]);
  if (rows.length !== 1) throw new Error("Précisez l’adresse du propriétaire de l’espace comme quatrième argument.");
  const server = await registerServer(rows[0].id, name, ip, os);
  if (server) {
    console.log(`Serveur créé : ${server.id}`);
    console.log("Clé d'API (affichée UNE SEULE FOIS) :");
    console.log(server.api_key);
  } else {
    console.error("Un serveur porte déjà ce nom.");
    process.exitCode = 1;
  }
} finally {
  await pool.end();
}
