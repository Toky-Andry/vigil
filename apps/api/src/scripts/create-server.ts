import { pool } from "../db.js";
import { registerServer } from "../register-server.js";

const [name, ip, os] = process.argv.slice(2);
if (!name) {
  console.error("Usage: npm run server:create -- <nom> [ip] [os]");
  process.exit(1);
}

try {
  const server = await registerServer(name, ip, os);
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
