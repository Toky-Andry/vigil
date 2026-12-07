import { CircleAlert, RefreshCw, ShieldCheck, TriangleAlert } from "lucide-react";
import type { Incident } from "@/lib/incidents-api";

type Props = { incidents: Incident[] | null; apiDown: boolean };

type Status = { label: string; tone: "ok" | "warn" | "danger" | "idle" };

function describe({ incidents, apiDown }: Props): Status {
  if (apiDown) return { label: "API injoignable", tone: "danger" };
  if (!incidents) return { label: "Synchronisation", tone: "idle" };
  if (incidents.some((incident) => incident.severity === "critical")) {
    return { label: "Incident critique", tone: "danger" };
  }
  if (incidents.length > 0) {
    const plural = incidents.length > 1 ? "s" : "";
    return { label: `${incidents.length} alerte${plural}`, tone: "warn" };
  }
  return { label: "API opérationnelle", tone: "ok" };
}

const TONES = {
  ok: { Icon: ShieldCheck, icon: "text-success", text: "text-muted" },
  idle: { Icon: RefreshCw, icon: "text-muted/60", text: "text-muted" },
  warn: { Icon: TriangleAlert, icon: "text-warning", text: "text-warning" },
  danger: { Icon: CircleAlert, icon: "text-danger", text: "text-danger" },
} as const;

export function SystemStatus(props: Props) {
  const { label, tone } = describe(props);
  const style = TONES[tone];

  return (
    <span className="inline-flex items-center gap-1.5 font-mono text-[10px] tracking-[0.14em] uppercase">
      <style.Icon
        size={12}
        strokeWidth={2.2}
        aria-hidden="true"
        className={style.icon}
      />
      <span className={style.text}>{label}</span>
    </span>
  );
}
