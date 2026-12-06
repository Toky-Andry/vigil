import { createHash, randomBytes } from "node:crypto";
import type { FastifyInstance } from "fastify";
import type { PoolClient } from "pg";
import { z } from "zod";
import { cookieValue, createSession, findSession, sessionKey, tokenHash } from "../auth.js";
import { config } from "../config.js";
import { pool } from "../db.js";
import { requestVerification, type SendVerification } from "../email-verification.js";
import { configuredGoogle, type GoogleIdentity, type GoogleProvider } from "../google-identity.js";

const flowCookie = "vigil_google";
const cookieAttributes = "Path=/api/v1/auth/google; HttpOnly; SameSite=Lax"
  + (process.env.NODE_ENV === "production" ? "; Secure" : "");
const randomToken = () => randomBytes(32).toString("base64url");
const randomValue = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const startBody = z.object({ mode: z.enum(["signin", "link"]), invitation: randomValue.optional() });
const callbackQuery = z.object({ state: randomValue, code: z.string().min(1).max(4096).optional() });

type Flow = { verifier: string; nonce: string; session_hash: string | null; invitation: string | null };
type Account = { id: string; email: string; verified: boolean };

async function findGoogleAccount(db: PoolClient, subject: string): Promise<Account | undefined> {
  const { rows } = await db.query<Account>(
    `SELECT u.id, u.email, u.email_verified_at IS NOT NULL AS verified
     FROM google_accounts g JOIN users u ON u.id=g.user_id WHERE g.subject=$1`, [subject],
  );
  return rows[0];
}

async function findOrCreateGoogleAccount(db: PoolClient, identity: GoogleIdentity): Promise<Account | undefined> {
  // Serialize sign-ins of the same Google identity, including its first registration.
  await db.query("SELECT pg_advisory_xact_lock(hashtext('vigil.google'), hashtext($1))", [identity.subject]);
  const existing = await findGoogleAccount(db, identity.subject);
  if (existing) return existing;
  const { rows: [user] } = await db.query<Account>(
    `INSERT INTO users (email, email_verified_at) VALUES ($1, CASE WHEN $2 THEN now() END)
     ON CONFLICT DO NOTHING RETURNING id, email, email_verified_at IS NOT NULL AS verified`,
    [identity.email, identity.authoritative],
  );
  if (!user) return;
  await db.query("INSERT INTO google_accounts (subject, user_id) VALUES ($1,$2)", [identity.subject, user.id]);
  return user;
}

export async function googleRoutes(
  app: FastifyInstance, options: { provider?: GoogleProvider; sendVerification: SendVerification },
) {
  const provider = options.provider ?? configuredGoogle();

  app.get("/status", async (req) => {
    if (!provider) return { enabled: false, linked: false };
    const user = await findSession(sessionKey(req));
    const linked = user && await pool.query("SELECT 1 FROM google_accounts WHERE user_id=$1", [user.id]);
    return { enabled: true, linked: Boolean(linked?.rowCount) };
  });

  app.post("/start", async (req, reply) => {
    if (!provider) return reply.code(503).send({ error: "google_unavailable" });
    const body = startBody.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: "invalid_google_request" });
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
    await pool.query("DELETE FROM google_signins WHERE expires_at<=now()");
    await pool.query(
      `INSERT INTO google_signins (state_hash,browser_hash,verifier,nonce,session_hash,invitation,expires_at)
       VALUES ($1,$2,$3,$4,$5,$6,now()+interval '10 minutes')`,
      [tokenHash(state), tokenHash(browser), verifier, nonce, key, linking ? null : body.data.invitation ?? null],
    );
    reply.header("set-cookie", `${flowCookie}=${browser}; ${cookieAttributes}; Max-Age=600`);
    return { url: authorizationUrl };
  });

  app.get("/callback", async (req, reply) => {
    reply.header("referrer-policy", "no-referrer");
    const to = (path: string) => reply.redirect(new URL(path, config.VIGIL_WEB_ORIGIN).href);
    const query = callbackQuery.safeParse(req.query);
    const browser = cookieValue(req.headers.cookie, flowCookie);
    if (!provider || !query.success || !randomValue.safeParse(browser).success || !browser) {
      return to("/login?google=expired");
    }
    const { rows: [flow] } = await pool.query<Flow>(
      `DELETE FROM google_signins WHERE state_hash=$1 AND browser_hash=$2 AND expires_at>now()
       RETURNING verifier, nonce, session_hash, invitation`,
      [tokenHash(query.data.state), tokenHash(browser)],
    );
    if (!flow) return to("/login?google=expired");
    reply.header("set-cookie", `${flowCookie}=; ${cookieAttributes}; Max-Age=0`);
    const invite = flow.invitation ? "#" + flow.invitation : "";
    const fail = (code: string) => to(flow.session_hash ? "/settings?google=" + code : "/login?google=" + code + invite);
    const session = flow.session_hash && flow.session_hash === sessionKey(req) ? await findSession(flow.session_hash) : null;
    if (flow.session_hash && !session?.emailVerified) return fail("expired");
    if (!query.data.code) return fail("cancelled");

    let identity: GoogleIdentity;
    try {
      identity = await provider.exchange(query.data.code, flow.verifier, flow.nonce);
    } catch {
      req.log.warn("Google identity exchange failed");
      return fail("failed");
    }

    if (session) {
      if (!identity.authoritative || identity.email !== session.email.toLowerCase()) return fail("email_mismatch");
      const { rows } = await pool.query(
        `INSERT INTO google_accounts (subject, user_id)
         SELECT $1, s.user_id FROM user_sessions s
         WHERE s.user_id=$2 AND s.token_hash=$3 AND s.expires_at>now()
         ON CONFLICT DO NOTHING RETURNING user_id`,
        [identity.subject, session.id, flow.session_hash],
      );
      if (rows.length || (await pool.query("SELECT 1 FROM google_accounts WHERE subject=$1 AND user_id=$2", [identity.subject, session.id])).rowCount) {
        return to("/settings?google=linked");
      }
      return fail("link_conflict");
    }

    const db = await pool.connect();
    let user: Account | undefined;
    let key: string | undefined;
    try {
      await db.query("BEGIN");
      user = await findOrCreateGoogleAccount(db, identity);
      if (user) key = await createSession(user.id, reply, db);
      await db.query("COMMIT");
    } catch (error) {
      await db.query("ROLLBACK");
      throw error;
    } finally {
      db.release();
    }
    if (!user || !key) return fail("account_exists");
    if (user.verified) return to(invite ? "/invite" + invite : "/dashboard");
    const delivery = await requestVerification(user, key, options.sendVerification);
    return to("/verify-email?mail=" + delivery + invite);
  });
}
