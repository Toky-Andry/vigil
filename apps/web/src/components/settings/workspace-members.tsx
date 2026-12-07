"use client";

import { useRef, useState, type FormEvent } from "react";
import { Copy, Users } from "lucide-react";
import { fetchDashboard } from "@/lib/api";
import { FALLBACK_POLL_MS, usePolling } from "@/hooks/use-polling";

type Entry = { id: string; email: string };
type Roster = { members: Entry[]; invitations: Entry[] };

async function loadMembers(signal: AbortSignal): Promise<Roster | "member"> {
  const res = await fetchDashboard("/api/v1/members", signal);
  if (res.status === 403) return "member";
  if (!res.ok) throw new Error("Impossible de charger les membres.");
  return res.json();
}

const button = "rounded-md border border-border px-3 py-2 text-xs hover:border-primary disabled:opacity-50";

export function WorkspaceMembers() {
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
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email }),
      });
      if (!res.ok) throw new Error(res.status === 409 ? "Cette personne a déjà accès à l’espace." : "Impossible de créer l’invitation.");
      setLink(window.location.origin + "/invite#" + (await res.json()).token);
      setMessage("Lien valable sept jours. Transmettez-le à " + email + ".");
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

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setMessage("Lien copié.");
    } catch {
      input.current?.select();
      setMessage("Copiez le lien sélectionné.");
    }
  }

  return <section className="mt-6 space-y-3 rounded-lg border border-border bg-surface p-4 text-sm">
    <h2 className="flex items-center gap-2 font-semibold">
      <Users size={17} className="text-primary" aria-hidden="true" />
      Membres
    </h2>
    {error && <p role="alert" className="text-danger">{error}</p>}
    {data === "member" ? <p className="text-muted">Le propriétaire de cet espace gère les invitations.</p> : data ? <>
      <p className="text-muted">Les membres peuvent superviser les serveurs et modifier les règles de cet espace.</p>
      <form onSubmit={invite} className="flex flex-wrap items-end gap-2">
        <label className="grid gap-1 text-xs text-muted">E-mail du collègue
          <input type="email" required maxLength={254} value={email} onChange={e => setEmail(e.target.value)}
            className="rounded border border-border bg-bg px-3 py-2 text-sm text-text" />
        </label>
        <button disabled={busy} className={button}>{replacesLink ? "Remplacer le lien d’invitation" : "Créer un lien d’invitation"}</button>
      </form>
      {replacesLink && <p className="text-xs text-muted">Le lien précédent cessera de fonctionner dès son remplacement.</p>}
      {link && <div className="flex flex-wrap gap-2">
        <input ref={input} aria-label="Lien d’invitation" readOnly value={link} onFocus={e => e.target.select()} className="min-w-0 flex-1 rounded border border-border bg-bg px-2 text-xs" />
        <button onClick={copy} className={`${button} inline-flex items-center gap-1.5`}>
          <Copy size={13} aria-hidden="true" />
          Copier le lien
        </button>
      </div>}
      {message && <p role="status">{message}</p>}
      {(["members", "invitations"] as const).map(kind => data[kind].length > 0 && <div key={kind}>
        <h3 className="mb-1 text-xs font-semibold text-muted">{kind === "members" ? "Membres de l’espace" : "Invitations en attente"}</h3>
        <ul className="divide-y divide-border">{data[kind].map(entry => <li key={entry.id} className="flex items-center justify-between gap-2 py-2">
          <span className="break-all">{entry.email}</span>
          <button className={button} disabled={busy} onClick={() => remove(kind, entry)}>{kind === "members" ? "Retirer l’accès" : "Annuler l’invitation"}</button>
        </li>)}</ul>
      </div>)}
    </> : !error && <p className="text-muted">Chargement des membres…</p>}
  </section>;
}
