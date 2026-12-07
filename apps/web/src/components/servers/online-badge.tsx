import { Ban, Radio, WifiOff } from "lucide-react";
import type { ServerSummary } from "@/lib/api";

const STYLES = {
  online: "border-success/30 bg-success/10 text-success",
  offline: "border-danger/30 bg-danger/10 text-danger",
  revoked: "border-border bg-bg text-muted",
} as const;

const LABELS = {
  online: { Icon: Radio, label: "En ligne" },
  offline: { Icon: WifiOff, label: "Hors ligne" },
  revoked: { Icon: Ban, label: "Révoqué" },
} as const;

export function OnlineBadge({ status }: { status: ServerSummary["status"] }) {
  const { Icon, label } = LABELS[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 font-mono text-[11px] leading-4 whitespace-nowrap ${STYLES[status]}`}
    >
      <Icon size={12} strokeWidth={2.2} aria-hidden="true" />
      {label}
    </span>
  );
}
