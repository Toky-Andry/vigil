import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import Fastify from "fastify";
import pg from "pg";

test("Google réutilise les sessions Vigil, sans fusion implicite des comptes", async () => {
  const connectionString = process.env.VIGIL_TEST_DATABASE_URL;
  assert.ok(connectionString, "Définissez VIGIL_TEST_DATABASE_URL.");
  const admin = new pg.Client({ connectionString });
  const schema = "google_auth_test_" + randomUUID().replaceAll("-", "");
  const app = Fastify();
  await admin.connect();
  try {
    await admin.query("CREATE SCHEMA " + schema);
    await admin.query("SET search_path TO " + schema);
    for (const name of ["001_init", "003_alerts", "004_auth", "005_workspaces", "006_email_verification", "007_google_auth", "008_github_auth", "015_workspace_roles"]) {
      await admin.query(await readFile(new URL(`../../../infra/db/${name}.sql`, import.meta.url), "utf8"));
    }
    const url = new URL(connectionString);
    url.searchParams.set("options", "-c search_path=" + schema);
    process.env.DATABASE_URL = url.toString();
    process.env.VIGIL_WEB_ORIGIN = "http://localhost:3000";
    const { hashPassword, requireUser } = await import("../src/auth.js");
    const { authRoutes } = await import("../src/routes/auth.js");
    const { pool } = await import("../src/db.js");
    try {
      const password = randomUUID();
      const { rows: [owner] } = await admin.query(
        "INSERT INTO users(email,password_hash,email_verified_at) VALUES('owner@gmail.com',$1,now()) RETURNING id",
        [await hashPassword(password)],
      );
      const { rows: [server] } = await admin.query(
        "INSERT INTO servers(workspace_id,name,api_key_prefix,api_key_hash) VALUES($1,'web','existing','existing') RETURNING id",
        [owner.id],
      );
      const identities = {
        owner: { subject: "google-owner", email: "owner@gmail.com", authoritative: true },
        member: { subject: "google-member", email: "member@gmail.com", authoritative: true },
        external: { subject: "google-external", email: "member@example.test", authoritative: false },
      };
      let exchanges = 0;
      let challenge = "";
      let expectedNonce = "";
      let mail = "";
      await app.register(authRoutes, {
        prefix: "/api/v1",
        google: {
          authorize({ state, nonce, challenge: codeChallenge }: { state: string; nonce: string; challenge: string }) {
            challenge = codeChallenge;
            expectedNonce = nonce;
            return "https://accounts.google.com/o/oauth2/v2/auth?state=" + state;
          },
          async exchange(code: string, verifier: string, nonce: string) {
            exchanges += 1;
            assert.equal(createHash("sha256").update(verifier).digest("base64url"), challenge);
            assert.equal(nonce, expectedNonce);
            const identity = identities[code as keyof typeof identities];
            assert.ok(identity);
            return identity;
          },
        },
        sendVerification: async (email: string, token: string) => {
          assert.equal(email, identities.external.email);
          mail = token;
        },
      });
      await app.register(async dashboard => {
        dashboard.addHook("onRequest", requireUser);
        await dashboard.register((await import("../src/routes/workspaces.js")).workspaceRoutes);
      }, { prefix: "/api/v1" });
      const root = "/api/v1/auth";
      const headers = (cookie?: string) => cookie ? { cookie } : {};
      const post = (path: string, payload: object, cookie?: string) => app.inject({ method: "POST", url: root + path, payload, headers: headers(cookie) });
      const get = (path: string, cookie?: string) => app.inject({ url: root + path, headers: headers(cookie) });
      function cookie(response: Awaited<ReturnType<typeof post>>, name: string) {
        const value = response.cookies.find(c => c.name === name)?.value;
        assert.ok(value, name);
        return name + "=" + value;
      }
      async function begin(mode: "signin" | "link", session?: string, invitation?: string) {
        const res = await post("/google/start", { mode, invitation }, session);
        assert.equal(res.statusCode, 200, res.body);
        const state = new URL(res.json().url).searchParams.get("state");
        assert.match(state ?? "", /^[A-Za-z0-9_-]{43}$/);
        return { callback: "/google/callback?state=" + state, cookie: cookie(res, "vigil_google") };
      }
      async function complete(mode: "signin" | "link", code: string, session?: string, invitation?: string) {
        const flow = await begin(mode, session, invitation);
        return get(flow.callback + "&code=" + code, [flow.cookie, session].filter(Boolean).join("; "));
      }
      const me = async (session: string) => (await get("/me", session)).json().user;
      assert.deepEqual((await get("/google/status")).json(), { enabled: true, linked: false });
      assert.equal((await post("/google/start", { mode: "link" })).statusCode, 401);
      const forged = await app.inject({ method: "POST", url: root + "/google/start", payload: { mode:"signin" }, headers: { origin: "https://unrelated.invalid" } });
      assert.equal(forged.statusCode, 403);

      const existing = await complete("signin", "owner");
      assert.match(existing.headers.location ?? "", /\/login\?google=account_exists$/);
      assert.ok(existing.cookies.every(c => c.name !== "vigil_session"));
      const local = cookie(await post("/login", { email: "owner@gmail.com", password }), "vigil_session");
      const wrongAccount = await complete("link", "member", local);
      assert.match(wrongAccount.headers.location ?? "", /\/settings\?google=email_mismatch$/);
      const lost = await begin("link", local);
      assert.match((await get(lost.callback + "&code=owner", lost.cookie)).headers.location ?? "", /google=expired/);
      const linked = await complete("link", "owner", local);
      assert.match(linked.headers.location ?? "", /\/settings\?google=linked$/);
      assert.deepEqual((await get("/google/status", local)).json(), { enabled: true, linked: true });
      const returning = cookie(await complete("signin", "owner"), "vigil_session");
      assert.equal((await me(returning)).id, owner.id);
      assert.equal((await admin.query("SELECT workspace_id FROM servers WHERE id=$1", [server.id])).rows[0].workspace_id, owner.id);

      const issued = await app.inject({
        method: "POST", url: "/api/v1/invitations", headers: { cookie: local }, payload: { email: identities.member.email },
      });
      assert.equal(issued.statusCode, 201, issued.body);
      const invitation = issued.json().token;
      const flow = await begin("signin", undefined, invitation);
      const before = exchanges;
      assert.match((await get(flow.callback + "&code=member")).headers.location ?? "", /google=expired/);
      assert.equal(exchanges, before);
      const member = await get(flow.callback + "&code=member", flow.cookie);
      assert.equal(member.headers.location, "http://localhost:3000/invite#" + invitation);
      const memberSession = cookie(member, "vigil_session");
      assert.equal((await me(memberSession)).emailVerified, true);
      const accepted = await app.inject({
        method: "POST", url: "/api/v1/invitations/accept", headers: { cookie: memberSession }, payload: { token: invitation },
      });
      assert.equal(accepted.statusCode, 200, accepted.body);
      assert.equal(accepted.json().workspace_id, owner.id);
      assert.match((await get(flow.callback + "&code=member", flow.cookie)).headers.location ?? "", /google=expired/);
      assert.equal(exchanges, before + 1);
      assert.equal((await post("/login", { email: "member@gmail.com", password })).statusCode, 401);

      const external = await complete("signin", "external", undefined, invitation);
      assert.equal(external.headers.location, "http://localhost:3000/verify-email?mail=sent#" + invitation);
      const externalSession = cookie(external, "vigil_session");
      assert.equal((await me(externalSession)).emailVerified, false);
      assert.equal((await post("/verification/confirm", { token: mail }, externalSession)).statusCode, 204);
      assert.equal((await me(externalSession)).emailVerified, true);
    } finally {
      await app.close();
      await pool.end();
    }
  } finally {
    try { await admin.query("DROP SCHEMA " + schema + " CASCADE"); }
    finally { await admin.end(); }
  }
});
