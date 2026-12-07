import { CheckCircle2, CircleAlert, CircleDot, Clock3, Info, TriangleAlert } from "lucide-react";
import type { Incident } from "@/lib/incidents-api";

const BASE =
  "inline-flex items-center gap-1.5 rounded border px-2 py-0.5 font-mono text-[11px] leading-4 whitespace-nowrap";

const SEVERITY = {
  critical: {
    Icon: CircleAlert,
    label: "Critique",
    className: "border-danger/30 bg-danger/10 text-danger",
  },
  warning: {
    Icon: TriangleAlert,
    label: "Alerte",
    className: "border-warning/30 bg-warning/10 text-warning",
  },
  info: {
    Icon: Info,
    label: "Info",
    className: "border-primary/30 bg-primary/10 text-primary",
  },
} as const;

const STATUS = {
  open: {
    Icon: CircleDot,
    label: "Ouvert",
    className: "border-danger/30 bg-danger/10 text-danger",
  },
  acknowledged: {
    Icon: Clock3,
    label: "En cours",
    className: "border-warning/30 bg-warning/10 text-warning",
  },
  resolved: {
    Icon: CheckCircle2,
    label: "Résolu",
    className: "border-success/30 bg-success/10 text-success",
  },
} as const;

export function SeverityBadge({ severity }: { severity: Incident["severity"] }) {
  const { Icon, label, className } = SEVERITY[severity];
  return (
    <span className={`${BASE} ${className}`}>
      <Icon size={12} strokeWidth={2.2} aria-hidden="true" />
      {label}
    </span>
  );
}

export function StatusBadge({ status }: { status: Incident["status"] }) {
  const { Icon, label, className } = STATUS[status];
  return (
    <span className={`${BASE} ${className}`}>
      <Icon size={12} strokeWidth={2.2} aria-hidden="true" />
      {label}
    </span>
  );
}
