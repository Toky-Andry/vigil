import { CircleAlert, RefreshCw, ShieldCheck, TriangleAlert } from "lucide-react";
import { useNotifications } from "./notification-center";

type Status = { label: string; tone: "ok" | "warn" | "danger" | "idle" };

function describe({ data, error }: ReturnType<typeof useNotifications>): Status {
  if (error) return { label: "Synchronisation interrompue", tone: "danger" };
  if (!data) return { label: "Synchronisation", tone: "idle" };
  if (data.critical_count) {
    return { label: "Incident critique", tone: "danger" };
  }
  if (data.open_count > 0) {
    const plural = data.open_count > 1 ? "s" : "";
    return { label: `${data.open_count} alerte${plural}`, tone: "warn" };
  }
  return { label: "API opérationnelle", tone: "ok" };
}

const TONES = {
  ok: { Icon: ShieldCheck, icon: "text-success", text: "text-muted" },
  idle: { Icon: RefreshCw, icon: "text-muted/60", text: "text-muted" },
  warn: { Icon: TriangleAlert, icon: "text-warning", text: "text-warning" },
  danger: { Icon: CircleAlert, icon: "text-danger", text: "text-danger" },
} as const;

export function SystemStatus() {
  const { label, tone } = describe(useNotifications());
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
