import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import test from "node:test";
import Fastify from "fastify";
import websocket from "@fastify/websocket";
import pg from "pg";

test("Migration, inscription, isolation et cycle complet d’une invitation", async () => {
  const connectionString = process.env.VIGIL_TEST_DATABASE_URL;
  assert.ok(connectionString, "Définissez VIGIL_TEST_DATABASE_URL.");
  const schema = "workspaces_test_" + randomUUID().replaceAll("-", "");
  const db = new pg.Client({ connectionString });
  await db.connect();
  await db.query("CREATE SCHEMA " + schema);
  const url = new URL(connectionString);
  url.searchParams.set("options", "-c search_path=" + schema);
  process.env.DATABASE_URL = url.toString();
  const { pool } = await import("../src/db.js");
  const { hashPassword, requireUser } = await import("../src/auth.js");
  const { publish } = await import("../src/events/bus.js");
  const app = Fastify();
  const migrate = async (name: string) => pool.query(await readFile(new URL(`../../../infra/db/${name}.sql`, import.meta.url), "utf8"));
  const password = randomUUID();
  try {
    for (const name of ["001_init", "002_indexes", "003_alerts", "004_auth"]) await migrate(name);
    const { rows: [owner] } = await pool.query("INSERT INTO users (email,password_hash) VALUES ('owner@example.test',$1) RETURNING id,email", [await hashPassword(password)]);
    const { rows: [server] } = await pool.query("INSERT INTO servers (name,api_key_prefix,api_key_hash) VALUES ('web','old','old') RETURNING id");
    const { rows: [incident] } = await pool.query("INSERT INTO incidents (server_id,method,severity) VALUES ($1,'heartbeat','critical') RETURNING id", [server.id]);
    await pool.query("INSERT INTO metrics (server_id,ts,cpu_pct) VALUES ($1,now(),42)", [server.id]);
    await pool.query("INSERT INTO experiments (server_id,scenario,injected_at,ended_at) VALUES ($1,'cpu',now(),now())", [server.id]);
    await pool.query("UPDATE alert_rules SET threshold=77 WHERE metric='cpu_pct'");
    await migrate("005_workspaces");
    await migrate("006_email_verification");
    await migrate("015_workspace_roles");
    await migrate("016_incident_emails");
    await migrate("013_metric_interval");
    await pool.query("UPDATE users SET email_verified_at=now() WHERE id=$1", [owner.id]);

    let message = "";
    let invitationHtml = "";
    const deliveries = new Map<string, string>();
    await app.register(websocket);
    await app.register((await import("../src/routes/auth.js")).authRoutes, { sendVerification: async (to: string, token: string) => {
      deliveries.set(to, token);
    } });
    await app.register((await import("../src/routes/stream.js")).streamRoutes);
    await app.register(async d => {
      d.addHook("onRequest", requireUser);
      await d.register((await import("../src/routes/workspaces.js")).workspaceRoutes, {
        mailer: async (_to: string, _subject: string, body: string, html?: string) => {
          invitationHtml = html ?? "";
          if (body.includes("administrateur")) throw new Error("offline");
          message = body;
        },
      });
      await d.register((await import("../src/routes/servers.js")).serverRoutes);
      await d.register((await import("../src/routes/incidents.js")).incidentRoutes);
      await d.register((await import("../src/routes/settings.js")).settingsRoutes);
      await d.register((await import("../src/routes/experiments.js")).experimentRoutes);
      await d.register((await import("../src/routes/evaluation.js")).evaluationRoutes);
    });
    async function sign(path: string, email: string, status: number) {
      const res = await app.inject({ method: "POST", url: path, payload: { email, password } });
      assert.equal(res.statusCode, status, res.body);
      const headers = { cookie: "vigil_session=" + res.cookies[0].value };
      if (path === "/auth/register") {
        const confirmed = await app.inject({ method: "POST", url: "/auth/verification/confirm", headers, payload: { token: deliveries.get(email) } });
        assert.equal(confirmed.statusCode, 204, confirmed.body);
      }
      return headers;
    }
    const alice = await sign("/auth/login", owner.email, 200);
    const email = "guest@example.test";
    const bob = await sign("/auth/register", email, 201);
    assert.equal((await app.inject({ method: "POST", url: "/auth/register", payload: { email: email.toUpperCase(), password } })).statusCode, 409);
    type Headers = typeof alice & { "x-vigil-workspace"?: string };
    const get = (url: string, headers: Headers) => app.inject({ url, headers });
    const post = (url: string, headers: Headers, payload: object) => app.inject({ method: "POST", url, headers, payload });
    const remove = (url: string, headers: Headers) => app.inject({ method: "DELETE", url, headers });
    const shared = { ...bob, "x-vigil-workspace": owner.id };
    const metrics = "/servers/" + server.id + "/metrics";
    assert.equal((await get(metrics, alice)).json().points[0].cpu_pct, 42);
    assert.deepEqual((await get("/servers", bob)).json(), []);
    assert.equal((await get(metrics, bob)).statusCode, 404);
    assert.equal((await get(metrics, shared)).statusCode, 403);
    assert.equal((await remove("/servers/" + server.id, bob)).statusCode, 404);
    assert.equal((await post("/servers/" + server.id + "/revoke", bob, {})).statusCode, 404);
    assert.deepEqual((await get("/incidents", bob)).json(), []);
    assert.deepEqual((await get("/notifications", bob)).json().items, []);
    assert.equal((await get("/notifications", shared)).statusCode, 403);
    const initialFeed = (await get("/notifications", alice)).json();
    assert.equal(initialFeed.critical_count, 1);
    assert.equal(initialFeed.open_count, 1);
    assert.equal(initialFeed.items[0].id, incident.id);
    assert.deepEqual((await get("/servers", alice)).json()[0].cpu_history, [42]);
    assert.equal((await get("/incidents/" + incident.id, bob)).statusCode, 404);
    assert.equal((await get("/evaluations/summary", bob)).json().experiment_count, 0);
    const active = await post("/experiments", alice, { server_id: server.id, scenario: "cpu" });
    assert.equal(active.statusCode, 201, active.body);
    assert.deepEqual((await get("/experiments/active", bob)).json(), []);
    assert.equal((await post("/experiments/" + active.json().id + "/end", bob, {})).statusCode, 404);
    assert.equal((await post("/experiments", bob, { server_id: server.id, scenario: "cpu" })).statusCode, 404);
    const rules = "/settings/alert-rules";
    const cpu = (await get(rules, alice)).json().find((r: { metric: string }) => r.metric === "cpu_pct");
    assert.equal(cpu.threshold, 77);
    assert.equal((await get(rules, bob)).json().find((r: { metric: string }) => r.metric === "cpu_pct").threshold, 85);
    assert.equal((await app.inject({ method: "PUT", url: rules + "/" + cpu.id, headers: bob,
      payload: { threshold: 1, duration_s: 10, severity: "critical", revision: cpu.revision } })).statusCode, 409);

    const ownServer = await post("/servers", bob, { name: "web" });
    assert.equal(ownServer.statusCode, 201, ownServer.body);
    const updated = await app.inject({ method: "PUT", url: rules + "/" + cpu.id, headers: alice,
      payload: { threshold: 1, duration_s: 10, severity: "critical", revision: cpu.revision } });
    assert.equal(updated.statusCode, 200);
    await pool.query("INSERT INTO metrics (server_id,ts,cpu_pct) VALUES ($1,now(),42)", [ownServer.json().id]);
    const { runAlertCycle } = await import("../src/alerts/scheduler.js");
    await runAlertCycle();
    const triggered = await pool.query("SELECT server_id FROM incidents WHERE method='static' AND status='open'");
    assert.deepEqual(triggered.rows, [{ server_id: server.id }]);
    const personal = (await get("/workspaces", bob)).json().personal;
    const invite = async (role?: string) => {
      const res = await post("/invitations", alice, { email: email.toUpperCase(), role, sendEmail: !!role });
      assert.equal(res.statusCode, 201, res.body);
      assert.equal(res.json().delivery, role === "admin" ? "unavailable" : role ? "sent" : "manual");
      assert.equal(res.json().role, role ?? "viewer");
      return { token: res.json().token };
    };
    const cancelled = await invite("admin");
    assert.match(invitationHtml, /Administrateur/);
    const listing = (await get("/members", alice)).json();
    assert.equal(listing.invitations.length, 1);
    assert.equal((await remove("/invitations/" + listing.invitations[0].id, alice)).statusCode, 204);
    const accept = "/invitations/accept";
    const check = "/invitations/check";
    async function expectLinkError(link: { token: string }, headers: Headers, status: number, error: string) {
      for (const path of [check, accept]) {
        const res = await post(path, headers, link);
        assert.equal(res.statusCode, status, res.body);
        assert.equal(res.json().error, error);
      }
    }
    await expectLinkError(cancelled, bob, 404, "invitation_unavailable");
    const expired = await invite();
    await pool.query("UPDATE workspace_invitations SET expires_at=now()-interval '1 second'");
    await expectLinkError(expired, bob, 410, "invitation_expired");
    const token = await invite("viewer");
    assert.ok(message.includes("/invite#" + token.token));
    assert.match(invitationHtml, /Observateur/);
    assert.match(invitationHtml, /Voir l’invitation/);
    assert.equal(invitationHtml.split("/invite#" + token.token + '"').length, 3);
    await expectLinkError(expired, bob, 404, "invitation_unavailable"); // Superseded by the new link.
    await expectLinkError(token, alice, 403, "invitation_account_mismatch");
    assert.equal((await post(check, alice, token)).json().recipient_email, email);
    const other = await sign("/auth/register", "other@example.test", 201);
    const mismatch = await post(check, other, token);
    assert.equal(mismatch.statusCode, 403);
    assert.equal(mismatch.json().recipient_email, undefined);
    assert.equal((await app.inject({ method: "POST", url: check, payload: token })).statusCode, 401);
    assert.deepEqual((await post(check, bob, token)).json(), { account_email: email, role: "viewer" });
    assert.deepEqual((await post(check, bob, token)).json(), { account_email: email, role: "viewer" });
    assert.equal((await get(metrics, shared)).statusCode, 403);
    const joined = await post(accept, bob, token);
    assert.equal(joined.statusCode, 200, joined.body);
    await expectLinkError(token, bob, 404, "invitation_unavailable");
    assert.equal((await get("/workspaces", bob)).json().spaces.length, 2);
    assert.equal((await get(metrics, shared)).statusCode, 200);
    assert.equal((await post("/invitations", shared, { email: "other@example.test" })).statusCode, 403);
    assert.equal((await remove("/members/" + personal, shared)).statusCode, 403);
    assert.equal((await get("/members", alice)).json().members[0].email, email);

    const change = (headers: Headers, role: string) => app.inject({
      method: "PUT", url: "/members/" + personal, headers, payload: { role },
    });
    assert.equal((await post("/servers", shared, { name: "test" })).statusCode, 403);
    assert.equal((await post("/experiments", shared, {})).statusCode, 403);
    assert.equal((await app.inject({ method: "PUT", url: rules + "/" + cpu.id, headers: shared, payload: {} })).statusCode, 403);
    assert.equal((await change(shared, "admin")).statusCode, 403);
    assert.equal((await change(alice, "owner")).statusCode, 400);
    assert.equal((await change(alice, "admin")).statusCode, 204);
    assert.equal((await post("/servers", shared, { name: "test" })).statusCode, 201);
    assert.equal((await remove("/servers/" + server.id, shared)).statusCode, 403);
    assert.equal((await post("/invitations", shared, { email })).statusCode, 403);
    assert.equal((await change(alice, "viewer")).statusCode, 204);
    assert.equal((await post("/servers/" + server.id + "/revoke", shared, {})).statusCode, 403);
    const prefs = "/settings/notifications";
    const subscribe = (payload: object) => app.inject({ method: "PUT", url: prefs, headers: shared, payload });
    assert.equal((await get(prefs, shared)).json().mode, "off");
    assert.equal((await subscribe({ mode: "all", recovery: true, email: owner.email })).statusCode, 400);
    assert.equal((await subscribe({ mode: "critical", recovery: true })).statusCode, 200);
    assert.equal((await get(prefs, alice)).json().mode, "off");
    assert.equal((await get(prefs, bob)).json().mode, "off");
    const { openIncident, resolveIncident } = await import("../src/alerts/incidents.js");
    const { sendNextNotification } = await import("../src/alerts/notifications.js");
    const mails: string[] = [];
    const mailer = async (to: string, subject: string, body: string, html?: string) => {
      assert.equal(to, email);
      assert.ok(body.includes("/incidents/") && body.includes("?workspace=" + owner.id));
      assert.ok(html?.includes("Consulter l’incident") && !html.includes("<script>"));
      mails.push(subject);
    };
    const spike = { serverId: server.id, method: "ewma" as const, metric: "ram_pct", severity: "warning", message: "<script>" };
    await resolveIncident(server.id, "heartbeat", null);
    await openIncident({ ...spike, method: "heartbeat", metric: null, severity: "critical" });
    assert.equal(await sendNextNotification(mailer), true);
    assert.match(mails.pop()!, /hors ligne/);
    await resolveIncident(server.id, "heartbeat", null);
    assert.equal(await sendNextNotification(mailer), true);
    assert.match(mails.pop()!, /résolu/);
    const feed = (await get("/notifications", shared)).json();
    assert.equal(feed.workspace, owner.id);
    assert.equal(feed.items[0].status, "resolved");
    assert.ok(feed.items[0].resolved_at);
    assert.equal(feed.open_count, feed.items.filter((item: { status: string }) => item.status !== "resolved").length);
    await openIncident(spike);
    assert.equal(await sendNextNotification(mailer), false);
    await subscribe({ mode: "all", recovery: true });
    const disk = { ...spike, metric: "disk_pct" };
    await openIncident(disk);
    await openIncident(disk);
    await assert.rejects(sendNextNotification(async () => { throw new Error("offline"); }));
    assert.equal(await sendNextNotification(mailer), false);
    await pool.query("UPDATE incident_emails SET next_attempt=now() WHERE attempts=1 AND next_attempt IS NOT NULL");
    await Promise.all([sendNextNotification(mailer), sendNextNotification(mailer)]);
    assert.equal(mails.length, 1);
    await resolveIncident(server.id, "ewma", "disk_pct");
    assert.equal(await sendNextNotification(mailer), true);
    assert.match(mails[1], /résolu/);
    await openIncident(disk);
    assert.equal(await sendNextNotification(mailer), false);
    await openIncident({ ...spike, method: "iforest", metric: "system" });
    await subscribe({ mode: "off", recovery: false });
    assert.equal(await sendNextNotification(mailer), false);
    await subscribe({ mode: "all", recovery: false });
    await openIncident({ ...spike, metric: "cpu_pct" });
    assert.equal(await sendNextNotification(mailer), true);
    await resolveIncident(server.id, "ewma", "cpu_pct");
    assert.equal(await sendNextNotification(mailer), false);
    await openIncident({ ...spike, method: "static", metric: "ram_pct" });
    const socket = await app.injectWS("/ws?workspace=" + owner.id, { headers: bob });
    const events: string[] = [];
    socket.on("message", raw => events.push(JSON.parse(raw.toString()).server_id));
    const timer = setInterval(() => {
      publish({ type: "metric", server_id: ownServer.json().id }, personal);
      publish({ type: "metric", server_id: server.id }, owner.id);
    }, 20);
    try {
      await once(socket, "message", { signal: AbortSignal.timeout(3000) });
      assert.ok(events.every(id => id === server.id));
      const closed = once(socket, "close", { signal: AbortSignal.timeout(3000) });
      assert.equal((await remove("/members/" + personal, alice)).statusCode, 204);
      assert.equal((await closed)[0], 1008);
      assert.equal(await sendNextNotification(mailer), false);
      assert.equal((await pool.query("SELECT * FROM incident_subscriptions")).rowCount, 0);
      assert.equal((await get(metrics, shared)).statusCode, 403);
      assert.equal((await get("/servers", bob)).json()[0].id, ownServer.json().id);
      assert.equal((await get("/workspaces", bob)).json().spaces.length, 1);
    } finally {
      clearInterval(timer);
      socket.terminate();
    }
  } finally {
    await app.close();
    await pool.end();
    try { await db.query("DROP SCHEMA " + schema + " CASCADE"); } finally { await db.end(); }
  }
});
