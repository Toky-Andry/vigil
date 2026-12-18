import { randomBytes } from "node:crypto";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { loginCredentials, tokenHash } from "../auth.js";
import { pool } from "../db.js";
import { notifyMemberRemoved } from "../events/bus.js";
import { config } from "../config.js";
import { sendMail } from "../mail.js";
import { actionEmail } from "../action-email.js";
import { checkRateLimit } from "../rate-limit.js";

const Id = z.object({ id: z.uuid() });
const Role = z.enum(["viewer", "admin"]);
const Invitation = loginCredentials.pick({ email: true }).extend({
  role: Role.default("viewer"), sendEmail: z.boolean().default(false),
});
const InvitationLink = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/) });
type LinkRequest = { Body: z.infer<typeof InvitationLink> };

async function checkRecipient(req: FastifyRequest<LinkRequest>, reply: FastifyReply) {
  const body = InvitationLink.safeParse(req.body);
  if (!body.success) return reply.code(400).send({ error: "invalid_invitation" });
  const { rows: [invite] } = await pool.query(
    `SELECT email, workspace_id, role, expires_at <= now() AS expired, email = lower($2) AS matches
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
  return invite;
}

export async function workspaceRoutes(app: FastifyInstance, options: { mailer?: typeof sendMail }) {
  app.get("/workspaces", async (req) => {
    const { rows } = await pool.query(
      `SELECT u.id, u.email, CASE WHEN u.id=$1 THEN 'owner' ELSE m.role END AS role
       FROM users u LEFT JOIN workspace_members m ON m.workspace_id=u.id AND m.user_id=$1
       WHERE u.id=$1 OR m.user_id IS NOT NULL ORDER BY (u.id=$1) DESC, u.email`, [req.user.id],
    );
    return { active: req.workspaceId, personal: req.user.id, spaces: rows };
  });

  app.post<LinkRequest>("/invitations/check", async (req, reply) => {
    const invite = await checkRecipient(req, reply);
    if (reply.sent) return;
    return { account_email: req.user.email, role: invite.role };
  });

  app.post<LinkRequest>("/invitations/accept", async (req, reply) => {
    await checkRecipient(req, reply);
    if (reply.sent) return;
    const { rows } = await pool.query(
      `WITH accepted AS (
         DELETE FROM workspace_invitations WHERE token_hash=$1 AND email=lower($2) AND expires_at>now()
         RETURNING workspace_id, role
       ), joined AS (
         INSERT INTO workspace_members (workspace_id,user_id,role) SELECT workspace_id,$3,role FROM accepted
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
        `SELECT u.id,u.email,m.role FROM workspace_members m JOIN users u ON u.id=m.user_id
         WHERE m.workspace_id=$1 ORDER BY u.email`, [req.workspaceId],
      );
      const invitations = await pool.query(
        "SELECT id,email,role,expires_at FROM workspace_invitations WHERE workspace_id=$1 AND expires_at>now() ORDER BY email", [req.workspaceId],
      );
      return { members: members.rows, invitations: invitations.rows };
    });

    owner.post("/invitations", async (req, reply) => {
      const parsed = Invitation.safeParse(req.body);
      if (!parsed.success) return reply.code(400).send({ error: "invalid_email" });
      const { email, role, sendEmail } = parsed.data;
      if (email === req.user.email.toLowerCase()) return reply.code(409).send({ error: "already_member" });
      const limit = checkRateLimit("invite:" + req.user.id, 20, 3600000);
      if (!limit.allowed) return reply.header("retry-after", String(limit.retryAfter)).code(429).send({ error: "rate_limited" });
      if (sendEmail) {
        const recipient = checkRateLimit("invite-mail:" + tokenHash(email), 3, 3600000);
        if (!recipient.allowed) return reply.header("retry-after", String(recipient.retryAfter)).code(429).send({ error: "rate_limited" });
      }
      const token = randomBytes(32).toString("base64url");
      const result = await pool.query(
        `INSERT INTO workspace_invitations (workspace_id,email,token_hash,expires_at,role)
         SELECT $1,$2,$3,now()+interval '7 days',$4 WHERE NOT EXISTS (
           SELECT FROM workspace_members m JOIN users u ON u.id=m.user_id
           WHERE m.workspace_id=$1 AND lower(u.email)=$2
         )
         ON CONFLICT (workspace_id,email) DO UPDATE SET token_hash=excluded.token_hash, expires_at=excluded.expires_at, role=excluded.role
         RETURNING expires_at`, [req.workspaceId, email, tokenHash(token), role],
      );
      if (!result.rowCount) return reply.code(409).send({ error: "already_member" });
      let delivery = "manual";
      if (sendEmail) {
        const link = new URL("/invite", config.VIGIL_WEB_ORIGIN);
        link.hash = token;
        const label = role === "admin" ? "administrateur" : "observateur";
        try {
          const subject = "Invitation à rejoindre un espace Vigil";
          const intro = `${req.user.email} vous invite à rejoindre son espace Vigil.`;
          const validity = "Ce lien est valable sept jours. Connectez-vous avec l’adresse qui a reçu cette invitation.";
          const safety = "Si vous ne connaissez pas cette personne, ignorez ce message.";
          const html = actionEmail({ url: link, subject, title: "Rejoignez un espace Vigil", intro,
            validity, safety, action: "Voir l’invitation", role });
          await (options.mailer ?? sendMail)(email, subject,
            `${intro} Vous aurez le rôle d’${label}.\n\n${link.href}\n\n${validity}\n\n${safety}`, html);
          delivery = "sent";
        } catch {
          delivery = "unavailable";
        }
      }
      return reply.code(201).send({ token, role, delivery, expires_at: result.rows[0].expires_at });
    });

    owner.put("/members/:id", async (req, reply) => {
      const params = Id.safeParse(req.params);
      const body = z.strictObject({ role: Role }).safeParse(req.body);
      if (!params.success || !body.success) return reply.code(400).send({ error: "invalid_role" });
      const result = await pool.query(
        "UPDATE workspace_members SET role=$3 WHERE workspace_id=$1 AND user_id=$2",
        [req.workspaceId, params.data.id, body.data.role],
      );
      if (!result.rowCount) return reply.code(404).send({ error: "member_not_found" });
      return reply.code(204).send();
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
