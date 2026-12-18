import { pool } from "../db.js";
import { config } from "../config.js";
import { sendMail } from "../mail.js";
import { actionEmail } from "../action-email.js";

const methods = { static: "Seuil fixe", heartbeat: "Absence de mesures", ewma: "EWMA", iforest: "Isolation Forest" };
const severity = { info: "Information", warning: "Avertissement", critical: "Critique" };

type Delivery = {
  user_id: string; workspace_id: string; incident_id: string; email: string;
  name: string; method: keyof typeof methods; severity: keyof typeof severity;
  message: string | null; detected_at: Date; resolved_at: Date | null;
  metric: string | null;
};

async function deliver(row: Delivery, mailer: typeof sendMail) {
  const url = new URL("/incidents/" + row.incident_id, config.VIGIL_WEB_ORIGIN);
  url.searchParams.set("workspace", row.workspace_id);
  const title = row.resolved_at ? "Incident résolu" : row.method === "heartbeat" ? "Serveur hors ligne" : "Nouvel incident";
  const metrics: Record<string, string> = { cpu_pct: "CPU", ram_pct: "RAM", disk_pct: "Disque" };
  const metric = row.metric && metrics[row.metric];
  const label = row.resolved_at ? "Retour à la normale" : severity[row.severity];
  const subject = `Vigil · ${title} · ${methods[row.method]}${metric ? " · " + metric : ""}`;
  const name = row.name.replace(/\s+/g, " ").slice(0, 100);
  const intro = `${name} — ${methods[row.method]}${metric ? " · " + metric : ""}. `
    + (row.resolved_at ? "L’incident est clôturé." : row.message ?? "Consultez les détails dans Vigil.");
  const time = (date: Date) => date.toLocaleString("fr-FR", { timeZone: "UTC" }) + " UTC";
  const validity = "Détection le " + time(row.detected_at) + (row.resolved_at ? " · Résolution le " + time(row.resolved_at) : "");
  const safety = "Vous avez activé ces alertes dans Vigil. Pour les modifier, ouvrez Paramètres → Notifications par e-mail.";
  const html = actionEmail({ url, subject, title, intro, validity, safety, action: "Consulter l’incident",
    incident: { label, tone: row.resolved_at ? "resolved" : row.severity } });
  await mailer(row.email, subject, [title, label, intro, validity, url.href, safety].join("\n\n"), html);
}

// A short lease lets another instance resume a failed job after a restart.
export async function sendNextNotification(mailer = sendMail) {
  const { rows: [row] } = await pool.query<Delivery>(`
    WITH candidate AS (
      SELECT e.incident_id,e.user_id,u.email,s.name,i.method,i.message,i.severity,
             i.detected_at,i.resolved_at,i.metric
      FROM incident_emails e
      JOIN incident_subscriptions p USING (workspace_id,user_id)
      JOIN users u ON u.id=e.user_id
      JOIN incidents i ON i.id=e.incident_id
      JOIN servers s ON s.id=i.server_id AND s.workspace_id=e.workspace_id
      WHERE e.next_attempt <= now() AND e.attempts < 3
        AND coalesce(i.resolved_at,i.detected_at) > now()-interval '1 hour'
        AND u.email_verified_at IS NOT NULL AND s.revoked_at IS NULL
        AND (p.mode='all' OR i.severity='critical')
        AND (i.resolved_at IS NULL OR p.recovery)
        AND (e.user_id=e.workspace_id OR EXISTS (
          SELECT FROM workspace_members m WHERE m.workspace_id=e.workspace_id AND m.user_id=e.user_id
        ))
      ORDER BY e.next_attempt LIMIT 1 FOR UPDATE OF e SKIP LOCKED
    )
    UPDATE incident_emails e SET attempts=attempts+1,next_attempt=now()+interval '2 minutes'
    FROM candidate c WHERE e.incident_id=c.incident_id AND e.user_id=c.user_id
    RETURNING c.*,e.workspace_id`);
  if (!row) return false;
  await deliver(row, mailer);
  // A resolution can arrive while the opening message is in flight.
  await pool.query(`UPDATE incident_emails SET attempts=0,opened_sent=true,
    next_attempt=CASE WHEN $3 AND EXISTS (
      SELECT FROM incidents WHERE id=$1 AND status='resolved'
    ) THEN now() ELSE NULL END
    WHERE incident_id=$1 AND user_id=$2`, [row.incident_id, row.user_id, !row.resolved_at]);
  return true;
}

export function startNotifications(onError: () => void) {
  let busy = false;
  const timer = setInterval(async () => {
    if (busy) return;
    busy = true;
    try {
      for (let n = 0; n < 5; n++) {
        if (!await sendNextNotification()) break;
      }
    } catch {
      onError();
    } finally {
      busy = false;
    }
  }, 10000);
  return () => clearInterval(timer);
}
