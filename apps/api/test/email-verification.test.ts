import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import test from "node:test";
import Fastify from "fastify";
import websocket from "@fastify/websocket";
import pg from "pg";

test("Une confirmation lie l’adresse à la session avant de donner accès à Vigil", async (t) => {
  const connectionString = process.env.VIGIL_TEST_DATABASE_URL;
  assert.ok(connectionString, "Définissez VIGIL_TEST_DATABASE_URL.");
  const schema = "email_test_" + randomUUID().replaceAll("-", "");
  const admin = new pg.Client({ connectionString });
  await admin.connect();
  t.after(async () => {
    try { await admin.query("DROP SCHEMA " + schema + " CASCADE"); }
    finally { await admin.end(); }
  });
  await admin.query("CREATE SCHEMA " + schema);
  const url = new URL(connectionString);
  url.searchParams.set("options", "-c search_path=" + schema);
  process.env.DATABASE_URL = url.toString();
  process.env.NODE_ENV = "development";
  process.env.VIGIL_WEB_ORIGIN = "http://localhost:3000";
  process.env.VIGIL_SMTP_URL = "smtp://127.0.0.1:1025";
  const { pool } = await import("../src/db.js");
  const { hashPassword, requireUser } = await import("../src/auth.js");
  const { authRoutes } = await import("../src/routes/auth.js");
  const app = Fastify();
  t.after(async () => {
    await app.close();
    await pool.end();
  });

  const migrate = async (file: string) => pool.query(await readFile(new URL(`../../../infra/db/${file}.sql`, import.meta.url), "utf8"));
  for (const file of ["001_init", "003_alerts", "004_auth", "005_workspaces"]) await migrate(file);
  const password = randomUUID();
  const email = "member@example.test";
  const legacyEmail = "owner@example.test";
  const hash = await hashPassword(password);
  const { rows: [owner] } = await pool.query("INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id", [legacyEmail, hash]);
  const { rows: [legacyServer] } = await pool.query(
    "INSERT INTO servers (workspace_id, name, api_key_prefix, api_key_hash) VALUES ($1,'existing','legacy','legacy') RETURNING id", [owner.id],
  );
  await migrate("006_email_verification");

  const deliveries = new Map<string, string>();
  let mailAvailable = true;
  await app.register(websocket);
  await app.register(authRoutes, { sendVerification: async (to: string, token: string) => {
    if (!mailAvailable) throw new Error("SMTP indisponible");
    deliveries.set(to, token);
  } });
  await app.register((await import("../src/routes/stream.js")).streamRoutes);
  await app.register(async (dashboard) => {
    dashboard.addHook("onRequest", requireUser);
    await dashboard.register((await import("../src/routes/servers.js")).serverRoutes);
    await dashboard.register((await import("../src/routes/workspaces.js")).workspaceRoutes);
  });

  type Headers = { cookie: string };
  const post = (url: string, payload: object, headers?: Headers) => app.inject({ method: "POST", url, payload, headers });
  const cookie = (result: Awaited<ReturnType<typeof post>>): Headers => ({ cookie: "vigil_session=" + result.cookies[0].value });
  const get = (url: string, headers: Headers) => app.inject({ url, headers });
  const sign = (email: string) => post("/auth/login", { email, password });
  const resend = (headers: Headers) => post("/auth/verification/resend", {}, headers);
  const confirm = (token: string, headers?: Headers) => post("/auth/verification/confirm", { token }, headers);

  const registered = await post("/auth/register", { email, password });
  assert.equal(registered.statusCode, 201, registered.body);
  const member = cookie(registered);
  const blocked = await get("/servers", member);
  assert.equal(blocked.statusCode, 403, blocked.body);
  assert.equal(blocked.json().error, "email_verification_required");
  const pendingUser = (await get("/auth/me", member)).json().user;
  assert.equal(pendingUser.emailVerified, false);
  assert.deepEqual(pendingUser.verification, { expiresInSeconds: 1800, inboxUrl: "http://localhost:8025" });
  const socket = await app.injectWS("/ws", { headers: member });
  try { assert.equal((await once(socket, "close", { signal: AbortSignal.timeout(3000) }))[0], 1008); }
  finally { socket.terminate(); }
  assert.equal(registered.json().verificationDelivery, "sent");
  const token = deliveries.get(email);
  assert.ok(token);
  const { rows: [link] } = await pool.query(
    "SELECT extract(epoch FROM expires_at - sent_at)::int AS lifetime FROM email_verifications",
  );
  assert.equal(link.lifetime, 1800);

  const legacyLogin = await sign(legacyEmail);
  assert.equal(legacyLogin.statusCode, 200, legacyLogin.body);
  const legacy = cookie(legacyLogin);
  assert.equal((await get("/servers", legacy)).statusCode, 403);
  assert.equal((await confirm(token)).statusCode, 401);
  assert.equal((await confirm(token, legacy)).statusCode, 400);
  const otherBrowser = cookie(await sign(email));
  assert.equal((await confirm(token, otherBrowser)).statusCode, 400);
  assert.equal((await resend(member)).statusCode, 429);

  await pool.query(
    "UPDATE email_verifications SET sent_at=now()-interval '31 minutes', expires_at=now()-interval '1 minute'",
  );
  assert.equal((await confirm(token, member)).statusCode, 400);
  mailAvailable = false;
  assert.equal((await resend(member)).statusCode, 503);
  mailAvailable = true;
  assert.equal((await resend(member)).statusCode, 204);
  const replacement = deliveries.get(email);
  assert.ok(replacement && replacement !== token);
  assert.equal((await confirm(token, member)).statusCode, 400);

  assert.equal((await resend(legacy)).statusCode, 204);
  const ownerToken = deliveries.get(legacyEmail);
  assert.ok(ownerToken);
  assert.equal((await confirm(ownerToken, legacy)).statusCode, 204);
  assert.equal((await get("/servers", legacy)).json()[0].id, legacyServer.id);
  const invite = await post("/invitations", { email }, legacy);
  assert.equal(invite.statusCode, 201, invite.body);
  const invitation = { token: invite.json().token };
  assert.equal((await post("/invitations/accept", invitation, member)).statusCode, 403);

  const attempts = await Promise.all([confirm(replacement, member), confirm(replacement, member)]);
  assert.deepEqual(attempts.map(result => result.statusCode).sort(), [204, 400]);
  assert.equal((await get("/auth/me", member)).json().user.emailVerified, true);
  assert.equal((await get("/servers", member)).statusCode, 200);
  assert.equal((await post("/invitations/accept", invitation, member)).json().workspace_id, owner.id);
});
