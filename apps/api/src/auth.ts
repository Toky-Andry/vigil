import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { EventEmitter } from "node:events";
import { promisify } from "node:util";
import type { FastifyReply, FastifyRequest } from "fastify";
import type { PoolClient } from "pg";
import { z } from "zod";
import { pool } from "./db.js";
import { trustedOrigin } from "./config.js";

const scrypt = promisify(scryptCallback);
const production = process.env.NODE_ENV === "production";
// Le site et l'API sont sur deux domaines différents avec l'offre gratuite
// Vercel + Render. Un cookie Lax ne partirait pas avec les requêtes fetch.
const COOKIE_NAME = production ? "__Host-vigil_session" : "vigil_session";
const SESSION_DAYS = 7;
const sessionEnds = new EventEmitter();
const cookieAttributes = `Path=/; HttpOnly; SameSite=${production ? "None" : "Lax"}${production ? "; Secure" : ""}`;

export const loginCredentials = z.object({
  email: z.string().trim().email().max(254).toLowerCase(),
  password: z.string().min(1).max(256),
});
export const adminCredentials = loginCredentials.extend({ password: loginCredentials.shape.password.min(12) });

declare module "fastify" {
  interface FastifyContextConfig {
    allowWorkspaceAdmin?: boolean;
    ownNotificationPreferences?: boolean;
  }
  interface FastifyRequest {
    user: Session;
    workspaceId: string;
  }
}

type Session = { id: string; email: string; emailVerified: boolean; expires_at: Date };

export function cookieValue(header: string | undefined, name: string): string | null {
  if (!header) return null;
  const prefix = `${name}=`;
  const item = header.split(";").map((part) => part.trim()).find((part) => part.startsWith(prefix));
  if (!item) return null;
  try {
    return decodeURIComponent(item.slice(prefix.length));
  } catch {
    return null;
  }
}

export function tokenHash(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const key = await scrypt(password, salt, 64) as Buffer;
  return `scrypt$${salt}$${key.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algorithm, salt, expected] = stored.split("$");
  if (algorithm !== "scrypt" || !salt || !expected) return false;
  const actual = await scrypt(password, salt, 64) as Buffer;
  const wanted = Buffer.from(expected, "hex");
  return wanted.length === actual.length && timingSafeEqual(wanted, actual);
}

export function sessionKey(req: FastifyRequest): string | null {
  const token = cookieValue(req.headers.cookie, COOKIE_NAME);
  return token ? tokenHash(token) : null;
}

export async function findSession(key: string | null): Promise<Session | null> {
  if (!key) return null;
  const { rows } = await pool.query<Session>(
    `SELECT u.id, u.email, u.email_verified_at IS NOT NULL AS "emailVerified", s.expires_at
     FROM user_sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [key],
  );
  return rows[0] ?? null;
}

export async function requireUser(req: FastifyRequest, reply: FastifyReply): Promise<void> {
  reply.header("cache-control", "no-store");
  if (!["GET", "HEAD", "OPTIONS"].includes(req.method) && !trustedOrigin(req.headers.origin)) {
    await reply.code(403).send({ error: "origin_not_allowed" });
    return;
  }
  const user = await findSession(sessionKey(req));
  if (!user) {
    await reply.code(401).send({ error: "authentication_required" });
    return;
  }
  if (!user.emailVerified) {
    await reply.code(403).send({ error: "email_verification_required" });
    return;
  }
  req.user = user;
  const workspace = req.headers["x-vigil-workspace"] ?? user.id;
  const role = typeof workspace === "string" && z.uuid().safeParse(workspace).success
    ? await workspaceRole(user.id, workspace) : null;
  if (!role || typeof workspace !== "string") {
    await reply.code(403).send({ error: "workspace_unavailable" });
    return;
  }
  if (role !== "owner" && !["GET", "HEAD", "OPTIONS"].includes(req.method)
      && !req.routeOptions.config.ownNotificationPreferences
      && !(role === "admin" && req.routeOptions.config.allowWorkspaceAdmin)) {
    await reply.code(403).send({ error: "insufficient_permissions" });
    return;
  }
  req.workspaceId = workspace;
}

async function workspaceRole(user: string, workspace: string) {
  if (workspace === user) return "owner";
  const membership = await pool.query<{role: "viewer" | "admin"}>("SELECT role FROM workspace_members WHERE workspace_id=$1 AND user_id=$2", [workspace, user]);
  return membership.rows[0]?.role;
}

export async function canAccessWorkspace(user: string, workspace: string): Promise<boolean> {
  return Boolean(await workspaceRole(user, workspace));
}

export async function createSession(userId: string, reply: FastifyReply, db: Pick<PoolClient, "query"> = pool): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const key = tokenHash(token);
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await db.query("DELETE FROM user_sessions WHERE expires_at <= now()");
  await db.query(
    "INSERT INTO user_sessions (user_id, token_hash, expires_at) VALUES ($1, $2, $3)",
    [userId, key, expiresAt],
  );
  reply.header(
    "set-cookie",
    `${COOKIE_NAME}=${token}; ${cookieAttributes}; Max-Age=${SESSION_DAYS * 86_400}`,
  );
  return key;
}

export function onSessionRevoked(key: string, close: () => void): () => void {
  sessionEnds.on(key, close);
  return () => sessionEnds.off(key, close);
}

export function notifySessionRevoked(key: string): void {
  sessionEnds.emit(key);
}

export function clearSessionCookie(reply: FastifyReply): void {
  reply.header("set-cookie", `${COOKIE_NAME}=; ${cookieAttributes}; Max-Age=0`);
}

export async function destroySession(req: FastifyRequest, reply: FastifyReply): Promise<void> {
  const key = sessionKey(req);
  if (key) {
    await pool.query("DELETE FROM user_sessions WHERE token_hash = $1", [key]);
    notifySessionRevoked(key);
  }
  clearSessionCookie(reply);
}
