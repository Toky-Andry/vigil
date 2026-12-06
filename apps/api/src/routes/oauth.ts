import { createHash, randomBytes } from "node:crypto";
import type { FastifyInstance } from "fastify";
import type { PoolClient } from "pg";
import { z } from "zod";
import { cookieValue, createSession, findSession, sessionKey, tokenHash } from "../auth.js";
import { config } from "../config.js";
import { pool } from "../db.js";
import { requestVerification, type SendVerification } from "../email-verification.js";
import { checkRateLimit } from "../rate-limit.js";
import type { OAuthIdentity, OAuthProvider, OAuthProviderName } from "../oauth-identity.js";

const randomToken = () => randomBytes(32).toString("base64url");
const randomValue = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const startBody = z.object({ mode: z.enum(["signin", "link"]), invitation: randomValue.optional() });
const callbackQuery = z.object({ state: randomValue, code: z.string().min(1).max(4096).optional() });

type Flow = { verifier: string; nonce: string; session_hash: string | null; invitation: string | null };
type Account = { id: string; email: string; verified: boolean };

async function findOAuthAccount(db: PoolClient, name: OAuthProviderName, subject: string): Promise<Account | undefined> {
  const { rows } = await db.query<Account>(
    `SELECT u.id, u.email, u.email_verified_at IS NOT NULL AS verified
     FROM oauth_accounts a JOIN users u ON u.id=a.user_id WHERE a.provider=$1 AND a.subject=$2`, [name, subject],
  );
  return rows[0];
}

async function findOrCreateOAuthAccount(db: PoolClient, name: OAuthProviderName, identity: OAuthIdentity): Promise<Account | undefined> {
  await db.query("SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))", ["vigil.oauth." + name, identity.subject]);
  const existing = await findOAuthAccount(db, name, identity.subject);
  if (existing || !identity.email) return existing;
  const { rows: [user] } = await db.query<Account>(
    `INSERT INTO users (email, email_verified_at) VALUES ($1, CASE WHEN $2 THEN now() END)
     ON CONFLICT DO NOTHING RETURNING id, email, email_verified_at IS NOT NULL AS verified`,
    [identity.email, identity.authoritative],
  );
  if (!user) return;
  await db.query("INSERT INTO oauth_accounts (provider, subject, user_id) VALUES ($1,$2,$3)", [name, identity.subject, user.id]);
  return user;
}

export async function oauthRoutes(
  app: FastifyInstance, options: { name: OAuthProviderName; provider?: OAuthProvider; sendVerification: SendVerification },
) {
  const { provider, name } = options;
  const flowCookie = "vigil_" + name;
  const cookieAttributes = `Path=/api/v1/auth/${name}; HttpOnly; SameSite=Lax`
    + (process.env.NODE_ENV === "production" ? "; Secure" : "");

  app.get("/status", async (req) => {
    if (!provider) return { enabled: false, linked: false };
    const user = await findSession(sessionKey(req));
    const linked = user && await pool.query("SELECT 1 FROM oauth_accounts WHERE provider=$1 AND user_id=$2", [name, user.id]);
    return { enabled: true, linked: Boolean(linked?.rowCount) };
  });

  app.post("/start", async (req, reply) => {
    const startLimit = checkRateLimit(`oauth-start:${name}:${req.ip}`, 20, 15 * 60 * 1000);
    if (!startLimit.allowed) {
      return reply.header("retry-after", String(startLimit.retryAfter)).code(429).send({ error: "rate_limited" });
    }
    if (!provider) return reply.code(503).send({ error: name + "_unavailable" });
    const body = startBody.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: "invalid_" + name + "_request" });
    const linking = body.data.mode === "link";
    const key = linking ? sessionKey(req) : null;
    if (linking && !(await findSession(key))?.emailVerified) {
      return reply.code(401).send({ error: "authentication_required" });
    }
    const state = randomToken();
    const browser = randomToken();
    const verifier = randomToken();
    const nonce = randomToken();
    const challenge = createHash("sha256").update(verifier).digest("base64url");
    const authorizationUrl = provider.authorize({ state, nonce, challenge });
    await pool.query("DELETE FROM oauth_signins WHERE expires_at<=now()");
    await pool.query(
      `INSERT INTO oauth_signins (provider,state_hash,browser_hash,verifier,nonce,session_hash,invitation,expires_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,now()+interval '10 minutes')`,
      [name, tokenHash(state), tokenHash(browser), verifier, nonce, key, linking ? null : body.data.invitation ?? null],
    );
    reply.header("set-cookie", `${flowCookie}=${browser}; ${cookieAttributes}; Max-Age=600`);
    return { url: authorizationUrl };
  });

  app.get("/callback", async (req, reply) => {
    const callbackLimit = checkRateLimit(`oauth-callback:${name}:${req.ip}`, 20, 15 * 60 * 1000);
    if (!callbackLimit.allowed) {
      return reply.header("retry-after", String(callbackLimit.retryAfter)).code(429).send({ error: "rate_limited" });
    }
    reply.header("referrer-policy", "no-referrer");
    const to = (path: string) => reply.redirect(new URL(path, config.VIGIL_WEB_ORIGIN).href);
    const query = callbackQuery.safeParse(req.query);
    const browser = cookieValue(req.headers.cookie, flowCookie);
    if (!provider || !query.success || !randomValue.safeParse(browser).success || !browser) {
      return to("/login?" + name + "=expired");
    }
    const { rows: [flow] } = await pool.query<Flow>(
      `DELETE FROM oauth_signins WHERE provider=$1 AND state_hash=$2 AND browser_hash=$3 AND expires_at>now()
       RETURNING verifier, nonce, session_hash, invitation`,
      [name, tokenHash(query.data.state), tokenHash(browser)],
    );
    if (!flow) return to("/login?" + name + "=expired");
    reply.header("set-cookie", `${flowCookie}=; ${cookieAttributes}; Max-Age=0`);
    const invite = flow.invitation ? "#" + flow.invitation : "";
    const fail = (code: string) => to(flow.session_hash ? "/settings?" + name + "=" + code : "/login?" + name + "=" + code + invite);
    const session = flow.session_hash && flow.session_hash === sessionKey(req) ? await findSession(flow.session_hash) : null;
    if (flow.session_hash && !session?.emailVerified) return fail("expired");
    if (!query.data.code) return fail("cancelled");

    let preferredEmail = session?.email;
    if (name === "github" && !preferredEmail && flow.invitation) {
      const { rows: [invitation] } = await pool.query<{ email: string }>(
        "SELECT email FROM workspace_invitations WHERE token_hash=$1 AND expires_at>now()", [tokenHash(flow.invitation)],
      );
      preferredEmail = invitation?.email;
    }
    let identity: OAuthIdentity;
    try {
      identity = await provider.exchange(query.data.code, flow.verifier, flow.nonce, preferredEmail);
    } catch {
      req.log.warn({ provider: name }, "OAuth identity exchange failed");
      return fail("failed");
    }

    if (session) {
      if (!identity.authoritative || identity.email !== session.email.toLowerCase()) return fail("email_mismatch");
      const { rows } = await pool.query(
        `INSERT INTO oauth_accounts (provider, subject, user_id)
         SELECT $1, $2, s.user_id FROM user_sessions s
         WHERE s.user_id=$3 AND s.token_hash=$4 AND s.expires_at>now()
         ON CONFLICT DO NOTHING RETURNING user_id`,
        [name, identity.subject, session.id, flow.session_hash],
      );
      if (rows.length || (await pool.query("SELECT 1 FROM oauth_accounts WHERE provider=$1 AND subject=$2 AND user_id=$3", [name, identity.subject, session.id])).rowCount) {
        return to("/settings?" + name + "=linked");
      }
      return fail("link_conflict");
    }

    const db = await pool.connect();
    let user: Account | undefined;
    let key: string | undefined;
    try {
      await db.query("BEGIN");
      user = await findOrCreateOAuthAccount(db, name, identity);
      if (user) key = await createSession(user.id, reply, db);
      await db.query("COMMIT");
    } catch (error) {
      await db.query("ROLLBACK");
      throw error;
    } finally {
      db.release();
    }
    if (!user || !key) {
      if (!identity.email) return to("/register?" + name + "=email_required" + invite);
      return fail("account_exists");
    }
    if (user.verified) return to(invite ? "/invite" + invite : "/dashboard");
    const delivery = await requestVerification(user, key, options.sendVerification);
    return to("/verify-email?mail=" + delivery + invite);
  });
}
