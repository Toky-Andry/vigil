import { randomBytes } from "node:crypto";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { loginCredentials, tokenHash } from "../auth.js";
import { pool } from "../db.js";
import { notifyMemberRemoved } from "../events/bus.js";

const Id = z.object({ id: z.uuid() });
const Invitation = loginCredentials.pick({ email: true });
const InvitationLink = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/) });
type LinkRequest = { Body: z.infer<typeof InvitationLink> };

async function checkRecipient(req: FastifyRequest<LinkRequest>, reply: FastifyReply) {
  const body = InvitationLink.safeParse(req.body);
  if (!body.success) return reply.code(400).send({ error: "invalid_invitation" });
  const { rows: [invite] } = await pool.query(
    `SELECT email, workspace_id, expires_at <= now() AS expired, email = lower($2) AS matches
     FROM workspace_invitations WHERE token_hash=$1`, [tokenHash(body.data.token), req.user.email],
  );
  if (!invite) return reply.code(404).send({ error: "invitation_unavailable" });
  if (invite.expired) return reply.code(410).send({ error: "invitation_expired" });
  if (!invite.matches) {
    return reply.code(403).send({
      error: "invitation_account_mismatch",
      account_email: req.user.email,
      ...(invite.workspace_id === req.user.id ? { recipient_email: invite.email } : {}),
    });
  }
}

export async function workspaceRoutes(app: FastifyInstance) {
  app.get("/workspaces", async (req) => {
    const { rows } = await pool.query(
      `SELECT id, email FROM users WHERE id=$1 OR id IN
       (SELECT workspace_id FROM workspace_members WHERE user_id=$1) ORDER BY (id=$1) DESC, email`, [req.user.id],
    );
    return { active: req.workspaceId, personal: req.user.id, spaces: rows };
  });

  app.post<LinkRequest>("/invitations/check", { preHandler: checkRecipient }, async (req) => ({
    account_email: req.user.email,
  }));

  app.post<LinkRequest>("/invitations/accept", { preHandler: checkRecipient }, async (req, reply) => {
    const { rows } = await pool.query(
      `WITH accepted AS (
         DELETE FROM workspace_invitations WHERE token_hash=$1 AND email=lower($2) AND expires_at>now()
         RETURNING workspace_id
       ), joined AS (
         INSERT INTO workspace_members (workspace_id,user_id) SELECT workspace_id,$3 FROM accepted
         ON CONFLICT DO NOTHING
       ) SELECT workspace_id FROM accepted`,
      [tokenHash(req.body.token), req.user.email, req.user.id],
    );
    if (!rows.length) return reply.code(404).send({ error: "invitation_unavailable" });
    return rows[0];
  });

  app.register(async (owner) => {
    owner.addHook("onRequest", async (req, reply) => {
      if (req.workspaceId !== req.user.id) return reply.code(403).send({ error: "owner_required" });
    });

    owner.get("/members", async (req) => {
      const members = await pool.query(
        `SELECT u.id,u.email FROM workspace_members m JOIN users u ON u.id=m.user_id
         WHERE m.workspace_id=$1 ORDER BY u.email`, [req.workspaceId],
      );
      const invitations = await pool.query(
        "SELECT id,email,expires_at FROM workspace_invitations WHERE workspace_id=$1 AND expires_at>now() ORDER BY email", [req.workspaceId],
      );
      return { members: members.rows, invitations: invitations.rows };
    });

    owner.post("/invitations", async (req, reply) => {
      const parsed = Invitation.safeParse(req.body);
      if (!parsed.success) return reply.code(400).send({ error: "invalid_email" });
      const email = parsed.data.email;
      if (email === req.user.email.toLowerCase()) return reply.code(409).send({ error: "already_member" });
      const token = randomBytes(32).toString("base64url");
      const result = await pool.query(
        `INSERT INTO workspace_invitations (workspace_id,email,token_hash,expires_at)
         SELECT $1,$2,$3,now()+interval '7 days' WHERE NOT EXISTS (
           SELECT FROM workspace_members m JOIN users u ON u.id=m.user_id
           WHERE m.workspace_id=$1 AND lower(u.email)=$2
         )
         ON CONFLICT (workspace_id,email) DO UPDATE SET token_hash=excluded.token_hash, expires_at=excluded.expires_at
         RETURNING expires_at`, [req.workspaceId, email, tokenHash(token)],
      );
      if (!result.rowCount) return reply.code(409).send({ error: "already_member" });
      return reply.code(201).send({ token, expires_at: result.rows[0].expires_at });
    });

    owner.delete("/invitations/:id", async (req, reply) => {
      const params = Id.safeParse(req.params);
      if (!params.success) return reply.code(400).send({ error: "invalid_id" });
      await pool.query("DELETE FROM workspace_invitations WHERE workspace_id=$1 AND id=$2", [req.workspaceId, params.data.id]);
      return reply.code(204).send();
    });

    owner.delete("/members/:id", async (req, reply) => {
      const params = Id.safeParse(req.params);
      if (!params.success) return reply.code(400).send({ error: "invalid_id" });
      await pool.query(
        `WITH removed AS (DELETE FROM workspace_members WHERE workspace_id=$1 AND user_id=$2)
         DELETE FROM workspace_invitations WHERE workspace_id=$1 AND email=(SELECT lower(email) FROM users WHERE id=$2)`,
        [req.workspaceId, params.data.id],
      );
      notifyMemberRemoved(req.workspaceId, params.data.id);
      return reply.code(204).send();
    });
  });
}
