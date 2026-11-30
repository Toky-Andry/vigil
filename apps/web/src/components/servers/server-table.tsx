import Link from "next/link";
import { useState } from "react";
import { OnlineBadge } from "@/components/servers/online-badge";
import { deleteServer, revokeAgent, type ServerSummary } from "@/lib/api";
import { formatDateTime, formatPct, formatRelative } from "@/lib/format";

const HEAD = ["Serveur", "Statut", "IP", "Système", "CPU", "RAM", "Disque", "Dernière mesure", "Actions"];
const CELL = "px-4 py-3";
const MONO = `${CELL} font-mono text-xs`;

function ServerActions({ server, onChange }: { server: ServerSummary; onChange: () => void }) {
  const [action, setAction] = useState<"delete" | "revoke" | null>(null);
  const [pending, setPending] = useState(false);
  const [completed, setCompleted] = useState<"delete" | "revoke" | null>(null);
  const [error, setError] = useState("");

  async function confirm() {
    if (!action || pending) return;
    setPending(true);
    setError("");
    try {
      if (action === "delete") await deleteServer(server.id);
      else await revokeAgent(server.id);
      setCompleted(action);
      setAction(null);
      onChange();
    } catch (cause) {
      setError(cause instanceof TypeError ? "Impossible de joindre l’API. Réessayez." :
        cause instanceof Error ? cause.message : "L’opération a échoué.");
    } finally {
      setPending(false);
    }
  }

  if (completed === "delete") return <span role="status" className="text-xs text-muted">Serveur supprimé.</span>;
  if (!action) {
    return (
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        {server.revoked_at && <span className="text-xs text-muted">Révoqué le {formatDateTime(Date.parse(server.revoked_at))}</span>}
        {!server.revoked_at && completed !== "revoke" &&
          <button type="button" className="text-sm text-muted hover:underline" onClick={() => setAction("revoke")}>Révoquer</button>}
        <button type="button" className="text-sm text-danger hover:underline" onClick={() => setAction("delete")}>Supprimer</button>
      </div>
    );
  }
  return (
    <div className="min-w-52 text-sm">
      {action === "delete" ? (
        <p>Supprimer <strong>{server.name}</strong> ? Sa clé, ses mesures, ses incidents et ses expériences seront définitivement effacés.</p>
      ) : <p>Bloquer les prochains envois de <strong>{server.name}</strong> ?</p>}
      <div className="mt-2 flex gap-3">
        <button type="button" disabled={pending} className="font-medium text-danger" onClick={confirm}>
          {action === "delete" ? "Supprimer définitivement" : "Confirmer"}
        </button>
        <button type="button" disabled={pending} className="text-muted" onClick={() => { setAction(null); setError(""); }}>Annuler</button>
      </div>
      {error && <p role="alert" className="mt-2 text-danger">{error}</p>}
    </div>
  );
}

function Row({ server: s, onChange }: { server: ServerSummary; onChange: () => void }) {
  const m = s.latest;
  return (
    <tr className="border-b border-border last:border-0 hover:bg-bg/40">
      <td className={`${CELL} font-medium`}>
        <Link href={`/servers/${s.id}`} className="hover:text-primary">{s.name}</Link>
      </td>
      <td className={CELL}><OnlineBadge status={s.status} /></td>
      <td className={MONO}>{s.ip ?? "—"}</td>
      <td className={`${CELL} text-muted`}>{s.os ?? "—"}</td>
      <td className={MONO}>{formatPct(m?.cpu_pct ?? null)}</td>
      <td className={MONO}>{formatPct(m?.ram_pct ?? null)}</td>
      <td className={MONO}>{formatPct(m?.disk_pct ?? null)}</td>
      <td className={`${CELL} text-muted`}>
        {s.last_seen_at ? formatRelative(s.last_seen_at) : "—"}
      </td>
      <td className={CELL}><ServerActions server={s} onChange={onChange} /></td>
    </tr>
  );
}

export function ServerTable({ servers, onChange }: { servers: ServerSummary[]; onChange: () => void }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border bg-surface">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-border text-xs uppercase text-muted">
            {HEAD.map((h) => (
              <th key={h} className="px-4 py-3 font-medium">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {servers.map((s) => (
            <Row key={s.id} server={s} onChange={onChange} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
