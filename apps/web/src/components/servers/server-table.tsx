import { useWorkspaceAccess } from "@/components/shell/workspace-switcher";
import Link from "next/link";
import { useState } from "react";
import { Clock3, Cpu, HardDrive, KeyRound, MemoryStick, Server, TriangleAlert, Trash2 } from "lucide-react";
import { OnlineBadge } from "@/components/servers/online-badge";
import { deleteServer, revokeAgent, type ServerSummary } from "@/lib/api";
import { formatDateTime, formatRelative } from "@/lib/format";

const HEAD: { label: string; icon?: typeof Server }[] = [
  { label: "Serveur", icon: Server },
  { label: "Statut" },
  { label: "IP" },
  { label: "Système" },
  { label: "CPU", icon: Cpu },
  { label: "RAM", icon: MemoryStick },
  { label: "Disque", icon: HardDrive },
  { label: "Dernière mesure", icon: Clock3 },
  { label: "Actions" },
];
const CELL = "px-4 py-3 align-middle";
const MONO = `${CELL} font-mono text-xs`;

function Metric({ value }: { value: number | null }) {
  const tone =
    value === null
      ? "bg-border"
      : value >= 90
        ? "bg-danger"
        : value >= 75
          ? "bg-warning"
          : "bg-primary-strong";
  return (
    <div className="w-20">
      <p className="font-mono text-xs">{value === null ? "—" : `${value.toFixed(1)} %`}</p>
      <div className="mt-1.5 h-1 rounded-full bg-border/60">
        <div
          className={`h-1 rounded-full ${tone}`}
          style={{ width: `${Math.min(100, Math.max(0, value ?? 0))}%` }}
        />
      </div>
    </div>
  );
}

function ServerActions({ server, onChange }: { server: ServerSummary; onChange: () => void }) {
  const { canEdit, isOwner } = useWorkspaceAccess();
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
      setError(
        cause instanceof TypeError
          ? "Impossible de joindre l’API. Réessayez."
          : cause instanceof Error
            ? cause.message
            : "L’opération a échoué.",
      );
    } finally {
      setPending(false);
    }
  }

  if (!canEdit || (!isOwner && action === "delete")) return <span className="text-xs text-muted">Lecture seule</span>;
  if (completed === "delete") return <span role="status" className="text-xs text-muted">Serveur supprimé.</span>;

  if (!action) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        {server.revoked_at && (
          <span className="text-xs text-muted">Révoqué le {formatDateTime(Date.parse(server.revoked_at))}</span>
        )}
        {!server.revoked_at && completed !== "revoke" && (
          <button
            type="button"
            className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-xs text-muted transition-colors hover:border-warning/60 hover:text-text"
            onClick={() => setAction("revoke")}
          >
            <KeyRound size={13} aria-hidden="true" /> Révoquer
          </button>
        )}
        {isOwner && <button
          type="button"
          className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-xs text-danger transition-colors hover:border-danger/60 hover:bg-danger/10"
          onClick={() => setAction("delete")}
        >
          <Trash2 size={13} aria-hidden="true" /> Supprimer
        </button>}
      </div>
    );
  }

  return (
    <div className="min-w-56 rounded-md border border-danger/30 bg-danger/5 p-3 text-sm">
      <p className="flex items-start gap-2">
        <TriangleAlert size={14} className="mt-0.5 shrink-0 text-danger" aria-hidden="true" />
        <span>
          {action === "delete" ? (
            <>
              Supprimer <strong>{server.name}</strong> ? Sa clé, ses mesures, ses incidents et ses expériences
              seront définitivement effacés.
            </>
          ) : (
            <>
              Bloquer les prochains envois de <strong>{server.name}</strong> ?
            </>
          )}
        </span>
      </p>
      <div className="mt-2 flex gap-3">
        <button type="button" disabled={pending} className="font-medium text-danger" onClick={confirm}>
          {action === "delete" ? "Supprimer définitivement" : "Confirmer"}
        </button>
        <button
          type="button"
          disabled={pending}
          className="text-muted"
          onClick={() => {
            setAction(null);
            setError("");
          }}
        >
          Annuler
        </button>
      </div>
      {error && <p role="alert" className="mt-2 text-danger">{error}</p>}
    </div>
  );
}

function Row({ server: s, onChange }: { server: ServerSummary; onChange: () => void }) {
  const m = s.latest;
  return (
    <tr className="group border-b border-border/70 transition-colors last:border-0 hover:bg-bg/50">
      <td className={`${CELL} font-medium`}>
        <Link href={`/servers/${s.id}`} className="inline-flex items-center gap-2 hover:text-primary">
          <span className="grid size-7 shrink-0 place-items-center rounded-md bg-bg text-primary">
            <Server size={14} aria-hidden="true" />
          </span>
          {s.name}
        </Link>
      </td>
      <td className={CELL}><OnlineBadge status={s.status} /></td>
      <td className={MONO}>{s.ip ?? "—"}</td>
      <td className={`${CELL} text-muted`}>{s.os ?? "—"}</td>
      <td className={CELL}><Metric value={m?.cpu_pct ?? null} /></td>
      <td className={CELL}><Metric value={m?.ram_pct ?? null} /></td>
      <td className={CELL}><Metric value={m?.disk_pct ?? null} /></td>
      <td className={`${CELL} whitespace-nowrap text-muted`}>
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
          <tr className="border-b border-border bg-bg/40 text-[10px] tracking-[0.12em] text-muted uppercase">
            {HEAD.map((h) => {
              const HeaderIcon = h.icon;
              return (
                <th key={h.label} className="px-4 py-3 font-medium whitespace-nowrap">
                  <span className="inline-flex items-center gap-1.5">
                    {HeaderIcon && <HeaderIcon size={12} className="text-muted/80" aria-hidden="true" />}
                    {h.label}
                  </span>
                </th>
              );
            })}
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
