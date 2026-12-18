import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import Fastify from "fastify";
import pg from "pg";

test("GitHub préserve les comptes Google, les invitations et la vérification d’e-mail", async () => {
  const connectionString = process.env.VIGIL_TEST_DATABASE_URL;
  assert.ok(connectionString);
  const admin = new pg.Client({ connectionString });
  const schema = "github_auth_test_" + randomUUID().replaceAll("-", "");
  const app = Fastify();
  await admin.connect();
  const migrate = async (file: string) => admin.query(await readFile(new URL(`../../../infra/db/${file}.sql`, import.meta.url), "utf8"));
  try {
    await admin.query("CREATE SCHEMA " + schema);
    await admin.query("SET search_path TO " + schema);
    for (const file of ["001_init", "003_alerts", "004_auth", "005_workspaces", "006_email_verification", "007_google_auth", "015_workspace_roles"]) {
      await migrate(file);
    }
    const url = new URL(connectionString);
    url.searchParams.set("options", "-c search_path=" + schema);
    process.env.DATABASE_URL = url.toString();
    process.env.VIGIL_WEB_ORIGIN = "http://localhost:3000";
    process.env.VIGIL_GITHUB_CLIENT_ID = "fixture-client";
    process.env.VIGIL_GITHUB_CLIENT_SECRET = "fixture-secret";
    process.env.VIGIL_GITHUB_REDIRECT_URI = "http://localhost:4000/api/v1/auth/github/callback";
    const { hashPassword, requireUser } = await import("../src/auth.js");
    const { pool } = await import("../src/db.js");
    try {
      const password = randomUUID();
      const { rows: [owner] } = await admin.query(
        "INSERT INTO users(email,password_hash,email_verified_at) VALUES('owner@example.test',$1,now()) RETURNING id",
        [await hashPassword(password)],
      );
      await admin.query("INSERT INTO google_accounts(subject,user_id) VALUES('existing-google',$1)", [owner.id]);
      await migrate("008_github_auth");
      await migrate("008_github_auth");
      const chosen = {
        owner: { subject: "11", email: "owner@example.test", authoritative: true },
        invited: { subject: "22", email: "invite@example.test", authoritative: true },
        unverified: { subject: "33", email: "pending@example.test", authoritative: false },
        no_email: { subject: "44", email: null, authoritative: false },
      };
      let challenge: string;
      let mail: string | undefined;
      const { authRoutes } = await import("../src/routes/auth.js");
      await app.register(authRoutes, {
        prefix: "/api/v1",
        google: {
          authorize: () => "https://accounts.google.com",
          async exchange() { return { subject: "existing-google", email: "owner@example.test", authoritative: true }; },
        },
        github: {
          authorize(options: { state: string; challenge: string }) {
            challenge = options.challenge;
            return "https://github.com/login/oauth/authorize?state=" + options.state;
          },
          async exchange(code: string, verifier: string, _nonce: string, preferredEmail?: string) {
            assert.equal(createHash("sha256").update(verifier).digest("base64url"), challenge);
            if (code === "invited") assert.equal(preferredEmail, chosen.invited.email);
            const identity = chosen[code as keyof typeof chosen];
            assert.ok(identity);
            return identity;
          },
        },
        sendVerification: async (email: string, token: string) => {
          assert.equal(email, chosen.unverified.email);
          mail = token;
        },
      });
      await app.register(async dashboard => {
        dashboard.addHook("onRequest", requireUser);
        await dashboard.register((await import("../src/routes/workspaces.js")).workspaceRoutes);
      }, { prefix: "/api/v1" });

      const root = "/api/v1";
      const headers = (cookie?: string) => cookie ? { cookie } : {};
      const post = (path: string, payload: object, cookie?: string) =>
        app.inject({ method: "POST", url: root + path, payload, headers: headers(cookie) });
      const get = (path: string, cookie?: string) => app.inject({ url: root + path, headers: headers(cookie) });
      const cookie = (res: Awaited<ReturnType<typeof post>>, name: string) => {
        const value = res.cookies.find(c => c.name === name)?.value;
        assert.ok(value, res.body);
        return name + "=" + value;
      };
      const local = cookie(await post("/auth/login", { email: "owner@example.test", password }), "vigil_session");
      assert.deepEqual((await get("/auth/google/status", local)).json(), { enabled: true, linked: true });
      assert.deepEqual((await get("/auth/github/status", local)).json(), { enabled: true, linked: false });

      async function begin(mode: string, session?: string, invitation?: string) {
        const start = await post("/auth/github/start", { mode, invitation }, session);
        assert.equal(start.statusCode, 200, start.body);
        const state = new URL(start.json().url).searchParams.get("state");
        return { state, cookie: cookie(start, "vigil_github") };
      }
      async function complete(code: string, session?: string, invitation?: string) {
        const flow = await begin(session ? "link" : "signin", session, invitation);
        return get("/auth/github/callback?state=" + flow.state + "&code=" + code, [flow.cookie, session].filter(Boolean).join("; "));
      }
      assert.match((await complete("owner")).headers.location ?? "", /login\?github=account_exists$/);
      assert.match((await complete("owner", local)).headers.location ?? "", /settings\?github=linked$/);
      assert.deepEqual((await get("/auth/github/status", local)).json(), { enabled: true, linked: true });
      const returned = cookie(await complete("owner"), "vigil_session");
      assert.equal((await get("/auth/me", returned)).json().user.id, owner.id);

      const issued = await post("/invitations", { email: chosen.invited.email }, local);
      assert.equal(issued.statusCode, 201, issued.body);
      const invitation = { token: issued.json().token };
      const flow = await begin("signin", undefined, invitation.token);
      const wrongCallback = await get("/auth/google/callback?code=invited&state=" + flow.state, flow.cookie.replace("vigil_github", "vigil_google"));
      assert.match(wrongCallback.headers.location ?? "", /google=expired/);
      const invited = await get("/auth/github/callback?code=invited&state=" + flow.state, flow.cookie);
      assert.equal(invited.headers.location, "http://localhost:3000/invite#" + invitation.token);
      const invitedSession = cookie(invited, "vigil_session");
      assert.equal((await get("/auth/me", invitedSession)).json().user.emailVerified, true);
      assert.equal((await post("/invitations/accept", invitation, invitedSession)).json().workspace_id, owner.id);

      const pending = await complete("unverified");
      assert.match(pending.headers.location ?? "", /verify-email\?mail=sent$/);
      const pendingSession = cookie(pending, "vigil_session");
      assert.equal((await get("/workspaces", pendingSession)).statusCode, 403);
      assert.ok(mail);
      assert.equal((await post("/auth/verification/confirm", { token: mail }, pendingSession)).statusCode, 204);
      assert.equal((await get("/workspaces", pendingSession)).statusCode, 200);

      const noEmail = await complete("no_email", undefined, invitation.token);
      assert.equal(noEmail.headers.location, "http://localhost:3000/register?github=email_required#" + invitation.token);
      assert.ok(noEmail.cookies.every(c => c.name !== "vigil_session"));
    } finally {
      await app.close();
      await pool.end();
    }
  } finally {
    try { await admin.query("DROP SCHEMA " + schema + " CASCADE"); }
    finally { await admin.end(); }
  }
});

test("Le fournisseur GitHub utilise PKCE et choisit une adresse privée vérifiée", async () => {
  const { configuredGithub } = await import("../src/github-identity.js");
  const sender: typeof fetch = async (request, options) => {
    const url = new URL(String(request));
    if (url.href === "https://github.com/login/oauth/access_token") {
      assert.equal(options?.method, "POST");
      assert.ok(options.body instanceof URLSearchParams);
      assert.equal(options.body.get("code"), "code-reçu");
      assert.equal(options.body.get("code_verifier"), "verifier");
      return Response.json({ access_token: "fixture-token" });
    }
    assert.equal(new Headers(options?.headers).get("authorization"), "Bearer fixture-token");
    if (url.href === "https://api.github.com/user") return Response.json({ id: 42, email: null });
    assert.equal(url.pathname, "/user/emails");
    return Response.json([
      { email: "hidden@users.noreply.github.com", primary: true, verified: true },
      { email: "work@example.test", primary: false, verified: true, visibility: "private" },
      { email: "invite@example.test", primary: false, verified: true, visibility: "private" },
    ]);
  };
  const github = configuredGithub(sender);
  assert.ok(github);
  const url = new URL(github.authorize({ state: "state", nonce: "nonce", challenge: "challenge" }));
  assert.equal(url.origin, "https://github.com");
  assert.equal(url.searchParams.get("scope"), "user:email");
  assert.equal(url.searchParams.get("code_challenge_method"), "S256");
  assert.equal(url.searchParams.get("code_challenge"), "challenge");
  assert.deepEqual(await github.exchange("code-reçu", "verifier", "nonce", "invite@example.test"), {
    subject: "42", email: "invite@example.test", authoritative: true,
  });
});
