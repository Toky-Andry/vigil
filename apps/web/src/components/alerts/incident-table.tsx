import Link from "next/link";
import {
  ChevronRight,
  CircleAlert,
  CircleDot,
  Clock3,
  Gauge,
  HeartPulse,
  MessageSquare,
  Network,
  Server,
  Timer,
  TrendingUp,
} from "lucide-react";
import { SeverityBadge, StatusBadge } from "@/components/alerts/badges";
import { formatDateTime, formatDuration, formatRelative } from "@/lib/format";
import { METHOD_LABELS } from "@/lib/incident-labels";
import type { Incident } from "@/lib/incidents-api";

const HEAD: { label: string; icon: typeof Server }[] = [
  { label: "Gravité", icon: CircleAlert },
  { label: "Serveur", icon: Server },
  { label: "Méthode", icon: Gauge },
  { label: "Message", icon: MessageSquare },
  { label: "Détecté", icon: Clock3 },
  { label: "Durée", icon: Timer },
  { label: "Statut", icon: CircleDot },
];

const ACCENT = {
  critical: "border-l-danger/70",
  warning: "border-l-warning/70",
  info: "border-l-primary/70",
} as const;

const METHOD_ICONS = {
  static: Gauge,
  heartbeat: HeartPulse,
  ewma: TrendingUp,
  iforest: Network,
} as const;

function Row({ incident: i }: { incident: Incident }) {
  const detected = new Date(i.detected_at).getTime();
  const MethodIcon = METHOD_ICONS[i.method];
  return (
    <tr
      className={`group border-b border-l-2 border-border/70 transition-colors last:border-0 hover:bg-bg/50 ${ACCENT[i.severity]}`}
    >
      <td className="px-4 py-3">
        <SeverityBadge severity={i.severity} />
      </td>
      <td className="px-4 py-3">
        <Link
          href={`/servers/${i.server_id}`}
          className="inline-flex items-center gap-1.5 font-medium hover:text-primary"
        >
          <Server size={13} className="shrink-0 text-muted" aria-hidden="true" />
          {i.server_name}
        </Link>
      </td>
      <td className="px-4 py-3">
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-mono text-[11px] text-muted">
          <MethodIcon size={13} className="shrink-0 text-primary" aria-hidden="true" />
          {METHOD_LABELS[i.method]}
        </span>
      </td>
      <td className="max-w-[24rem] px-4 py-3">
        <Link
          href={`/incidents/${i.id}`}
          className="inline-flex items-start gap-1 hover:text-primary hover:underline"
        >
          <span className="line-clamp-2">{i.message ?? "Voir l’incident"}</span>
          <ChevronRight
            size={14}
            aria-hidden="true"
            className="mt-0.5 shrink-0 text-muted opacity-0 transition-opacity group-hover:opacity-100"
          />
        </Link>
      </td>
      <td className="px-4 py-3 whitespace-nowrap text-muted" title={formatDateTime(detected)}>
        {formatRelative(i.detected_at)}
      </td>
      <td className="px-4 py-3 font-mono text-xs whitespace-nowrap">
        {formatDuration(i.detected_at, i.resolved_at)}
      </td>
      <td className="px-4 py-3">
        <StatusBadge status={i.status} />
      </td>
    </tr>
  );
}

export function IncidentTable({ incidents }: { incidents: Incident[] }) {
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
                    <HeaderIcon size={12} className="text-muted/80" aria-hidden="true" />
                    {h.label}
                  </span>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {incidents.map((i) => (
            <Row key={i.id} incident={i} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
