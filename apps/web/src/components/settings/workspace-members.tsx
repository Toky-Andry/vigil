"use client";

import { useRef, useState, type FormEvent } from "react";
import { Copy, Users } from "lucide-react";
import { fetchDashboard } from "@/lib/api";
import { FALLBACK_POLL_MS, usePolling } from "@/hooks/use-polling";

import { useWorkspaceAccess } from "@/components/shell/workspace-switcher";

type Role = "viewer" | "admin";
const labels = { viewer: "Observateur", admin: "Administrateur" };
type Entry = { id: string; email: string; role: Role };
type Roster = { members: Entry[]; invitations: Entry[] };

async function loadMembers(signal: AbortSignal): Promise<Roster | "member"> {
  const res = await fetchDashboard("/api/v1/members", signal);
  if (res.status === 403) return "member";
  if (!res.ok) throw new Error("Impossible de charger les membres.");
  return res.json();
}

const FIELD = "mt-1.5 h-9 w-full rounded-md border border-border bg-bg px-2.5 text-sm text-text outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/15";
const ROW_ACTION = "shrink-0 rounded-md px-2 py-1 font-mono text-[10px] tracking-[0.08em] text-muted uppercase transition-colors hover:bg-danger/10 hover:text-danger disabled:opacity-50";

function Avatar({ email }: { email: string }) {
  return (
    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-border/30 font-mono text-[10px] text-muted uppercase">
      {email.charAt(0)}
    </span>
  );
}

export function WorkspaceMembers() {
  const { role: currentRole } = useWorkspaceAccess();
  const [role, setRole] = useState<Role>("viewer");
  const [sendEmail, setSendEmail] = useState(true);
  const [revision, setRevision] = useState(0);
  const { data, error } = usePolling(loadMembers, FALLBACK_POLL_MS, revision);
  const [email, setEmail] = useState("");
  const [link, setLink] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const replacesLink = data && data !== "member" && data.invitations.some(entry => entry.email === email.trim().toLowerCase());

  async function invite(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setLink("");
    setMessage("");
    try {
      const res = await fetchDashboard("/api/v1/invitations", undefined, {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, role, sendEmail }),
      });
      if (res.status === 429) throw new Error("Limite d’invitations atteinte. Réessayez dans une heure.");
      if (!res.ok) throw new Error(res.status === 409 ? "Cette personne a déjà accès à l’espace." : "Impossible de créer l’invitation.");
      const result = await res.json();
      setLink(window.location.origin + "/invite#" + result.token);
      setMessage((result.delivery === "sent" ? "Invitation envoyée à " + email + ". "
        : (result.delivery === "unavailable" ? "Envoi impossible. " : "") + "Transmettez le lien à " + email + ". ")
        + "Lien valable sept jours.");
      setRole("viewer");
      setEmail("");
      setRevision(value => value + 1);
    } catch (cause) {
      setMessage((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(kind: "members" | "invitations", entry: Entry) {
    setBusy(true);
    setMessage("");
    try {
      const res = await fetchDashboard("/api/v1/" + kind + "/" + entry.id, undefined, { method: "DELETE" });
      if (!res.ok) throw new Error("Impossible d’enregistrer la modification.");
      setLink("");
      setMessage(kind === "members" ? "Accès retiré pour " + entry.email + "." : "Invitation annulée.");
      setRevision(value => value + 1);
    } catch (cause) {
      setMessage((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function changeRole(entry: Entry, next: Role) {
    setBusy(true);
    setLink("");
    try {
      const res = await fetchDashboard("/api/v1/members/" + entry.id, undefined, {
        method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ role: next }),
      });
      if (!res.ok) throw new Error();
      setMessage(entry.email + " a maintenant le rôle " + labels[next] + ".");
      setRevision(value => value + 1);
    } catch {
      setMessage("Impossible de modifier le rôle.");
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setMessage("Lien copié.");
    } catch {
      input.current?.select();
      setMessage("Copiez le lien sélectionné.");
    }
  }

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-surface/50 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-5 py-4">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Users size={15} className="text-primary" aria-hidden="true" />
            Membres
          </h2>
          <p className="mt-1 text-xs text-muted">
            Les observateurs ont un accès en lecture seule. Les administrateurs peuvent ajouter des serveurs, révoquer leurs clés, modifier les règles et lancer des essais.
          </p>
        </div>
        {data && data !== "member" && (
          <span className="font-mono text-[10px] tracking-[0.12em] text-muted uppercase">
            {data.members.length} membre{data.members.length > 1 ? "s" : ""}
          </span>
        )}
      </div>

      <div className="space-y-4 px-5 py-4">
        {error && <p role="alert" className="text-xs text-danger">{error}</p>}

        {data === "member" ? (
          <p className="text-muted">{currentRole && currentRole !== "owner" && labels[currentRole] + " · "}Le propriétaire gère les invitations et les rôles.</p>
        ) : data ? (
          <>
            <form onSubmit={invite} className="flex flex-wrap items-end gap-2">
              <label className="min-w-52 flex-1">
                <span className="font-mono text-[10px] tracking-[0.12em] text-muted uppercase">E-mail du collègue</span>
                <input
                  type="email"
                  required
                  maxLength={254}
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  className={`${FIELD} border-border`}
                  placeholder="prenom@exemple.com"
                />
              </label>
              <label className="text-xs text-muted">
                Rôle
                <select className={FIELD} value={role} disabled={busy} onChange={e => setRole(e.target.value as Role)}>
                  <option value="viewer">Observateur</option>
                  <option value="admin">Administrateur</option>
                </select>
              </label>
              <label className="flex h-9 items-center gap-2 text-xs">
                <input type="checkbox" checked={sendEmail} disabled={busy} onChange={e => setSendEmail(e.target.checked)} />
                Envoyer par e-mail
              </label>
              <button
                disabled={busy}
                className="inline-flex h-9 items-center gap-2 rounded-md bg-primary-strong px-3 text-xs font-semibold text-bg transition-[filter] hover:brightness-110 disabled:opacity-50"
              >
                {sendEmail ? "Inviter" : replacesLink ? "Remplacer le lien" : "Créer un lien"}
              </button>
            </form>

            {replacesLink && <p className="text-xs text-muted">Le lien précédent cessera de fonctionner dès son remplacement.</p>}

            {link && (
              <div className="flex flex-wrap gap-2">
                <input
                  ref={input}
                  aria-label="Lien d’invitation"
                  readOnly
                  value={link}
                  onFocus={e => e.target.select()}
                  className="h-9 min-w-0 flex-1 rounded-md border border-border bg-bg px-2.5 font-mono text-[11px] text-muted"
                />
                <button onClick={copy} className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border px-3 text-xs transition-colors hover:border-primary">
                  <Copy size={13} aria-hidden="true" />
                  Copier
                </button>
              </div>
            )}

            {message && <p role="status" className="text-xs text-muted">{message}</p>}

            {(["members", "invitations"] as const).map(kind => data[kind].length > 0 && (
              <div key={kind}>
                <h3 className="mb-1 font-mono text-[10px] tracking-[0.12em] text-muted uppercase">
                  {kind === "members" ? "Membres de l’espace" : "Invitations en attente"}
                </h3>
                <ul className="divide-y divide-border">
                  {data[kind].map(entry => (
                    <li key={entry.id} className="flex flex-wrap items-center gap-3 py-2.5">
                      <Avatar email={entry.email} />
                      <span className="min-w-0 flex-1 basis-36 truncate">{entry.email}</span>
                      {kind === "members" ? (
                        <select aria-label={"Rôle de " + entry.email} disabled={busy} value={entry.role}
                          className="rounded-md border border-border bg-bg p-2 text-xs"
                          onChange={e => changeRole(entry, e.target.value as Role)}>
                          <option value="viewer">Observateur</option>
                          <option value="admin">Administrateur</option>
                        </select>
                      ) : <span className="text-xs text-muted">{labels[entry.role]}</span>}
                      <button className={ROW_ACTION} disabled={busy} onClick={() => remove(kind, entry)}>
                        {kind === "members" ? "Retirer" : "Annuler"}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </>
        ) : (
          !error && <p className="text-muted">Chargement des membres…</p>
        )}
      </div>
    </section>
  );
}
