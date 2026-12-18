import Link from "next/link";
import { ArrowUpRight, Cpu, HardDrive, MemoryStick, Server } from "lucide-react";
import { Meter } from "@/components/meter";
import { OnlineBadge } from "@/components/servers/online-badge";
import { SeverityBadge } from "@/components/alerts/badges";
import type { ServerSummary } from "@/lib/api";
import { formatRelative } from "@/lib/format";

const accent = {
  critical: "border-danger/60",
  warning: "border-warning/60",
  info: "border-primary/60",
};

function CpuHistory({ values }: { values: (number | null)[] }) {
  if (values.length < 2 || values.filter(v => v !== null).length < 2) return null;
  const path = values.map((value, i) => value === null ? "" :
    `${i && values[i - 1] !== null ? "L" : "M"}${(i * 320 / (values.length - 1)).toFixed(1)},${(100 - value).toFixed(1)}`).join(" ");
  const last = values[values.length - 1];
  return <figure className="mt-4 rounded-lg border border-white/5 bg-bg/55 p-3">
    <figcaption className="flex items-center justify-between text-xs text-muted">
      <span>Activité CPU</span><span>{values.length} dernières mesures</span>
    </figcaption>
    <svg viewBox="0 -5 320 110" preserveAspectRatio="none" className="mt-2 h-16 w-full overflow-visible text-primary" aria-hidden>
      <path d="M0 0H320 M0 50H320 M0 100H320" stroke="currentColor" strokeOpacity=".18" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />
      {values.every(v => v !== null) && <path d={path + " L320,100 H0 Z"} fill="currentColor" opacity=".1" />}
      <path d={path} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      {last !== null && <path d={`M320,${100 - last}h.01`} stroke="currentColor" strokeWidth="6" strokeLinecap="round" vectorEffect="non-scaling-stroke" />}
    </svg>
  </figure>;
}

export function ServerCard({ server }: { server: ServerSummary }) {
  const { latest, priority_incident: incident } = server;
  const subtitle = [server.ip, server.os].filter(Boolean).join(" · ");

  return (
    <article className={`relative flex min-w-0 flex-col rounded-lg border bg-surface p-4 hover:border-primary ${incident ? accent[incident.severity] : "border-border"}`}>
      <Link href={`/servers/${server.id}`} className="group block after:absolute after:inset-0 after:rounded-lg">
        <header className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1 basis-28 wrap-anywhere">
            <h3 className="flex items-center gap-2 font-semibold group-hover:text-primary">
              <Server size={15} className="shrink-0 text-primary" aria-hidden="true" />
              {server.name}
            </h3>
            {subtitle && <p className="mt-1 font-mono text-xs text-muted">{subtitle}</p>}
          </div>
          <OnlineBadge status={server.status} />
        </header>
      </Link>
      {incident && (
        <Link href={`/incidents/${incident.id}`} className="relative mt-3 flex items-center gap-3 rounded-md bg-bg/50 px-3 py-2 hover:bg-bg">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <SeverityBadge severity={incident.severity} />
              {server.open_incidents > 1 && <span>{server.open_incidents} incidents ouverts</span>}
            </div>
            <p className="mt-1.5 line-clamp-2 text-sm wrap-anywhere">{incident.message || "Voir le diagnostic"}</p>
            <span className="sr-only">Diagnostic de {server.name}</span>
          </div>
          <ArrowUpRight className="shrink-0 text-primary" size={17} aria-hidden="true" />
        </Link>
      )}
      <CpuHistory values={server.cpu_history ?? []} />
      <div className="mt-auto space-y-3 pt-5">
        <Meter label="CPU" value={latest?.cpu_pct ?? null} icon={Cpu} />
        <Meter label="RAM" value={latest?.ram_pct ?? null} icon={MemoryStick} />
        <Meter label="Disque" value={latest?.disk_pct ?? null} icon={HardDrive} />
      </div>
      <p className="mt-4 text-xs text-muted">
        {server.last_seen_at ? (
          <>Dernier contact : <time dateTime={server.last_seen_at}>{formatRelative(server.last_seen_at)}</time></>
        ) : "En attente de la première mesure"}
      </p>
    </article>
  );
}
