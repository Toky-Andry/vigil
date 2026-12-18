import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import test from "node:test";
import Fastify from "fastify";
import websocket from "@fastify/websocket";
import pg from "pg";

test("La suppression confirmée ferme les sessions et conserve les autres espaces", async () => {
  const connectionString = process.env.VIGIL_TEST_DATABASE_URL;
  assert.ok(connectionString, "Définissez VIGIL_TEST_DATABASE_URL.");
  const admin = new pg.Client({ connectionString });
  const schema = "account_delete_test_" + randomUUID().replaceAll("-", "");
  const app = Fastify();
  await admin.connect();
  try {
    await admin.query("CREATE SCHEMA " + schema);
    await admin.query("SET search_path TO " + schema);
    for (const file of ["001_init", "002_indexes", "003_alerts", "004_auth", "005_workspaces", "006_email_verification",
      "007_google_auth", "008_github_auth", "009_account_deletion", "015_workspace_roles"]) {
      await admin.query(await readFile(new URL(`../../../infra/db/${file}.sql`, import.meta.url), "utf8"));
    }
    const url = new URL(connectionString);
    url.searchParams.set("options", "-c search_path=" + schema);
    process.env.DATABASE_URL = url.toString();
    const { tokenHash, requireUser } = await import("../src/auth.js");
    const { pool } = await import("../src/db.js");
    try {
      const email = "supprimer@example.test";
      const { rows: [owner] } = await admin.query(
        "INSERT INTO users(email,email_verified_at) VALUES ($1,now()) RETURNING id", [email],
      );
      const { rows: [other] } = await admin.query(
        "INSERT INTO users(email,email_verified_at) VALUES ('conserver@example.test',now()) RETURNING id",
      );
      const { rows: [colleague] } = await admin.query(
        "INSERT INTO users(email,email_verified_at) VALUES ('collegue@example.test',now()) RETURNING id",
      );
      const { rows: [unverified] } = await admin.query(
        "INSERT INTO users(email) VALUES ('sans-verification@example.test') RETURNING id",
      );
      async function session(id: string) {
        const token = randomUUID();
        await admin.query("INSERT INTO user_sessions(user_id,token_hash,expires_at) VALUES($1,$2,now()+interval '1 day')", [id, tokenHash(token)]);
        return "vigil_session=" + token;
      }
      const current = await session(owner.id);
      const second = await session(owner.id);
      const otherCookie = await session(other.id);
      const colleagueCookie = await session(colleague.id);
      const unverifiedCookie = await session(unverified.id);
      await admin.query("INSERT INTO oauth_accounts(provider,subject,user_id) VALUES('github','gh-owner',$1)", [owner.id]);
      const { rows: [removedServer, keptServer] } = await admin.query(
        "INSERT INTO servers(workspace_id,name,api_key_prefix,api_key_hash) VALUES($1,'Supprimer','a','a'),($2,'Conserver','b','b') RETURNING id",
        [owner.id, other.id],
      );
      await admin.query("INSERT INTO metrics(server_id,ts,cpu_pct) VALUES($1,now(),42),($2,now(),43)", [removedServer.id, keptServer.id]);
      await admin.query("INSERT INTO incidents(server_id,method,severity) VALUES($1,'static','warning'),($2,'static','warning')", [removedServer.id, keptServer.id]);
      await admin.query("INSERT INTO experiments(server_id,scenario,injected_at) VALUES($1,'cpu',now()),($2,'cpu',now())", [removedServer.id, keptServer.id]);
      await admin.query("INSERT INTO workspace_members(workspace_id,user_id) VALUES($1,$2),($2,$1),($2,$3)", [owner.id, other.id, colleague.id]);
      await admin.query(
        "INSERT INTO workspace_invitations(workspace_id,email,token_hash,expires_at) VALUES($1,'invite@example.test','a',now()+interval '1 day'),($2,$3,'b',now()+interval '1 day'),($2,'autre@example.test','c',now()+interval '1 day')",
        [owner.id, other.id, email],
      );

      let mail: string | undefined;
      let mailUnavailable = false;
      const { authRoutes } = await import("../src/routes/auth.js");
      await app.register(websocket);
      await app.register(authRoutes, { sendDeletion: async (recipient: string, token: string) => {
        assert.equal(recipient, email);
        if (mailUnavailable) throw new Error("SMTP indisponible");
        mail = token;
      } });
      await app.register((await import("../src/routes/stream.js")).streamRoutes);
      await app.register(async dashboard => {
        dashboard.addHook("onRequest", requireUser);
        await dashboard.register((await import("../src/routes/servers.js")).serverRoutes);
      });

      const endpoint = "/auth/account/deletion";
      const post = (path: string, payload: object, cookie: string, origin?: string) =>
        app.inject({
          method: "POST", url: endpoint + path, payload,
          headers: { cookie, "x-vigil-workspace": other.id, ...(origin && { origin }) },
        });
      const preview = await app.inject({ url: endpoint, headers: { cookie: current, "x-vigil-workspace": other.id } });
      assert.equal(preview.statusCode, 200, preview.body);
      const impact = { servers: 1, incidents: 1, experiments: 1, rules: 3, members: 1, sharedWorkspaces: 1 };
      assert.deepEqual(preview.json().impact, impact);
      assert.equal((await app.inject({ url: endpoint })).statusCode, 401);
      assert.equal((await app.inject({ url: endpoint, headers: { cookie: unverifiedCookie } })).statusCode, 403);
      assert.equal((await post("", {}, unverifiedCookie)).statusCode, 403);
      assert.equal(mail, undefined);
      assert.equal((await post("", {}, current, "https://unrelated.invalid")).statusCode, 403);
      assert.equal((await post("", {}, current)).statusCode, 204);
      assert.ok(mail);
      const firstToken = mail;
      assert.equal((await post("/preview", { token: firstToken }, unverifiedCookie)).statusCode, 403);
      assert.equal((await post("/confirm", { token: firstToken }, unverifiedCookie)).statusCode, 403);
      assert.equal((await post("", {}, current)).statusCode, 429);
      assert.equal((await app.inject({ url: endpoint + "/confirm?token=" + firstToken, headers: { cookie: current } })).statusCode, 404);
      const review = await post("/preview", { token: firstToken }, current);
      assert.equal(review.statusCode, 200, review.body);
      assert.equal(review.json().email, email);
      assert.deepEqual(review.json().impact, impact);
      assert.equal((await app.inject({ url: "/auth/me", headers: { cookie: current } })).statusCode, 200);
      assert.equal((await post("/preview", { token: firstToken }, second)).statusCode, 400);
      assert.equal((await post("/preview", { token: firstToken }, otherCookie)).statusCode, 400);
      assert.equal((await post("/confirm", { token: firstToken }, second)).statusCode, 400);
      assert.equal((await post("/confirm", { token: firstToken }, otherCookie)).statusCode, 400);
      await admin.query("UPDATE account_deletions SET sent_at=now()-interval '61 seconds' WHERE user_id=$1", [owner.id]);
      mailUnavailable = true;
      assert.equal((await post("", {}, current)).statusCode, 503);
      mailUnavailable = false;
      const afterMailFailure = await post("/preview", { token: firstToken }, current);
      assert.equal(afterMailFailure.statusCode, 200, afterMailFailure.body);
      await admin.query("UPDATE account_deletions SET expires_at=now()-interval '1 second',sent_at=now()-interval '11 minutes'");
      assert.equal((await post("/preview", { token: firstToken }, current)).statusCode, 400);
      assert.equal((await post("/confirm", { token: firstToken }, current)).statusCode, 400);
      assert.equal((await post("", {}, current)).statusCode, 204);
      assert.ok(mail && mail !== firstToken);

      const secondSocket = await app.injectWS("/ws", { headers: { cookie: second } });
      const memberSocket = await app.injectWS("/ws?workspace=" + owner.id, { headers: { cookie: otherCookie } });
      const { publish } = await import("../src/events/bus.js");
      const timer = setInterval(() => publish({ type: "metric", server_id: removedServer.id }, owner.id), 15);
      try {
        await Promise.all([secondSocket, memberSocket].map(socket => once(socket, "message", { signal: AbortSignal.timeout(3000) })));
        const closed = Promise.all([secondSocket, memberSocket].map(async socket =>
          (await once(socket, "close", { signal: AbortSignal.timeout(3000) }))[0],
        ));
        const removed = await post("/confirm", { token: mail }, current);
        assert.equal(removed.statusCode, 204, removed.body);
        assert.equal(removed.cookies.find(c => c.name === "vigil_session")?.maxAge, 0);
        assert.deepEqual(await closed, [1008, 1008]);
      } finally {
        clearInterval(timer);
        secondSocket.terminate();
        memberSocket.terminate();
      }
      assert.equal((await post("/confirm", { token: mail }, current)).statusCode, 401);
      assert.equal((await app.inject({ url: "/auth/me", headers: { cookie: second } })).statusCode, 401);
      assert.deepEqual((await admin.query("SELECT email FROM users ORDER BY email")).rows, [
        { email: "collegue@example.test" }, { email: "conserver@example.test" }, { email: "sans-verification@example.test" },
      ]);
      for (const table of ["metrics", "incidents", "experiments"]) {
        assert.deepEqual((await admin.query("SELECT server_id FROM " + table)).rows, [{ server_id: keptServer.id }]);
      }
      assert.deepEqual((await admin.query("SELECT workspace_id,user_id FROM workspace_members")).rows, [
        { workspace_id: other.id, user_id: colleague.id },
      ]);
      assert.equal((await admin.query("SELECT count(*)::int AS n FROM oauth_accounts")).rows[0].n, 0);
      assert.deepEqual((await admin.query("SELECT email FROM workspace_invitations")).rows, [{ email: "autre@example.test" }]);
      const { rows: rules } = await admin.query("SELECT workspace_id,count(*)::int AS n FROM alert_rules GROUP BY workspace_id");
      assert.deepEqual(new Map(rules.map(rule => [rule.workspace_id, rule.n])), new Map([[other.id, 3], [colleague.id, 3], [unverified.id, 3]]));
      const ownServers = await app.inject({ url: "/servers", headers: { cookie: otherCookie } });
      const sharedServers = await app.inject({ url: "/servers", headers: { cookie: colleagueCookie, "x-vigil-workspace": other.id } });
      for (const response of [ownServers, sharedServers]) {
        assert.equal(response.statusCode, 200, response.body);
        assert.deepEqual(response.json().map((server: { id: string }) => server.id), [keptServer.id]);
      }
    } finally {
      await app.close();
      await pool.end();
    }
  } finally {
    try { await admin.query("DROP SCHEMA " + schema + " CASCADE"); }
    finally { await admin.end(); }
  }
});
