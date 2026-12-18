import Fastify from "fastify";
import { startDetector } from "./detector.js";
import cors from "@fastify/cors";
import websocket from "@fastify/websocket";
import { startAlertEngine } from "./alerts/scheduler.js";
import { startNotifications } from "./alerts/notifications.js";
import { config, corsOrigins } from "./config.js";
import { pool } from "./db.js";
import { incidentRoutes } from "./routes/incidents.js";
import { evaluationRoutes } from "./routes/evaluation.js";
import { experimentRoutes } from "./routes/experiments.js";
import { ingestRoutes } from "./routes/ingest.js";
import { serverRoutes } from "./routes/servers.js";
import { streamRoutes } from "./routes/stream.js";
import { internalRoutes } from "./routes/internal.js";
import { settingsRoutes } from "./routes/settings.js";
import { workspaceRoutes } from "./routes/workspaces.js";
import { authRoutes } from "./routes/auth.js";
import { requireUser } from "./auth.js";

const production = process.env.NODE_ENV === "production";
const app = Fastify({
  // Render place l'API derrière un proxy. Sans ce réglage, toutes les
  // requêtes partagent l'adresse du proxy et les limites de débit sont fausses.
  trustProxy: production ? (_address: string, hop: number) => hop < 1 : false,
  logger: { serializers: { req: (req) => ({
    method: req.method,
    url: req.url?.split("?", 1)[0],
    host: req.host,
    remoteAddress: req.ip,
    remotePort: req.socket?.remotePort,
  }) } },
  bodyLimit: 16 * 1024,
});

app.setNotFoundHandler((_req, reply) => reply.code(404).send({ error: "not_found" }));

app.setErrorHandler((error, req, reply) => {
  const status = error instanceof Error && "statusCode" in error ? error.statusCode : undefined;
  if (typeof status === "number" && Number.isInteger(status) && status >= 400 && status < 500) {
    return reply.code(status).send({ error: "invalid_request" });
  }
  // Les exceptions PostgreSQL et SMTP peuvent contenir des données privées.
  req.log.error({ route: req.routeOptions.url, type: error instanceof Error ? error.name : "unknown" }, "Request failed");
  reply.removeHeader("set-cookie");
  return reply.code(500).send({ error: "internal_error" });
});

app.addHook("onSend", async (_req, reply, payload) => {
  reply.header("x-content-type-options", "nosniff");
  reply.header("x-frame-options", "DENY");
  reply.header("referrer-policy", "no-referrer");
  reply.header("permissions-policy", "camera=(), microphone=(), geolocation=()");
  reply.header("cross-origin-opener-policy", "same-origin");
  reply.header("cross-origin-resource-policy", "cross-origin");
  reply.header("content-security-policy", "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
  reply.header("cache-control", "no-store");
  reply.header("x-permitted-cross-domain-policies", "none");
  if (production) reply.header("strict-transport-security", "max-age=31536000; includeSubDomains");
  return payload;
});

let detector: ReturnType<typeof startDetector> | undefined;
app.get("/health", async (_req, reply) => {
  try {
    await pool.query("SELECT 1");
    return { status: "ok", detector: detector?.status() };
  } catch {
    return reply.code(503).send({ status: "db_unavailable" });
  }
});

await app.register(cors, { origin: corsOrigins, credentials: true, methods: ["GET", "HEAD", "POST", "PUT", "DELETE"] });
await app.register(websocket, { options: { maxPayload: 1024 } });

await app.register(ingestRoutes, { prefix: "/api/v1" });
await app.register(authRoutes, { prefix: "/api/v1" });
await app.register(async (dashboard) => {
  dashboard.addHook("onRequest", requireUser);
  await dashboard.register(workspaceRoutes);
  await dashboard.register(serverRoutes);
  await dashboard.register(incidentRoutes);
  await dashboard.register(evaluationRoutes);
  await dashboard.register(experimentRoutes);
  await dashboard.register(settingsRoutes);
}, { prefix: "/api/v1" });
await app.register(streamRoutes);
await app.register(internalRoutes, { prefix: "/internal/v1" });

// Require the migration before exposing public registration on an existing installation.
await pool.query("SELECT workspace_id FROM workspace_members LIMIT 0");
await pool.query("SELECT user_id FROM email_verifications LIMIT 0");
await pool.query("SELECT user_id FROM account_deletions LIMIT 0");
if (config.VIGIL_GOOGLE_CLIENT_ID || config.VIGIL_GITHUB_CLIENT_ID) {
  await pool.query("SELECT provider, subject FROM oauth_accounts LIMIT 0");
  await pool.query("SELECT provider, state_hash FROM oauth_signins LIMIT 0");
}
const stopAlerts = startAlertEngine(app.log);
const stopNotifications = startNotifications(() => app.log.warn("Échec du traitement des notifications par e-mail"));

const close = async () => {
  detector?.stop();
  stopAlerts();
  stopNotifications();
  await app.close();
  await pool.end();
  process.exit(0);
};
process.on("SIGINT", close);
process.on("SIGTERM", close);

await app.listen({ port: config.PORT, host: config.HOST });
if (process.env.RENDER === "true" && process.env.VIGIL_EMBEDDED_DETECTOR !== "false") {
  detector = startDetector(app.log);
}
