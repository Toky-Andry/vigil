import type { ServerSummary } from "@/lib/api";

const STYLES = {
  online: "bg-success/15 text-success",
  offline: "bg-danger/15 text-danger",
  revoked: "bg-muted/15 text-muted",
} as const;
const LABELS = { online: "Online", offline: "Offline", revoked: "Révoqué" } as const;

export function OnlineBadge({ status }: { status: ServerSummary["status"] }) {
  return (
    <span className={`rounded px-2 py-0.5 font-mono text-xs ${STYLES[status]}`}>
      {LABELS[status]}
    </span>
  );
}
