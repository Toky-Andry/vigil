import Link from "next/link";
import { Cpu, HardDrive, MemoryStick, Server } from "lucide-react";
import { Meter } from "@/components/meter";
import { OnlineBadge } from "@/components/servers/online-badge";
import type { ServerSummary } from "@/lib/api";

const CARD = [
  "block rounded-lg border border-border bg-surface p-4",
  "transition-colors hover:border-primary-strong",
].join(" ");
const STALE = "opacity-60"; // les valeurs d'un serveur hors ligne sont périmées

export function ServerCard({ server }: { server: ServerSummary }) {
  const m = server.latest;
  const subtitle = [server.ip, server.os].filter(Boolean).join(" · ") || "—";
  return (
    <Link
      href={`/servers/${server.id}`}
      className={server.status === "offline" ? `${CARD} ${STALE}` : CARD}
    >
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0 wrap-anywhere">
          <h2 className="flex items-center gap-2 font-semibold">
            <Server size={15} className="shrink-0 text-primary" aria-hidden="true" />
            {server.name}
          </h2>
          <p className="font-mono text-xs text-muted">{subtitle}</p>
        </div>
        <OnlineBadge status={server.status} />
      </header>
      <div className="mt-4 space-y-3">
        <Meter label="CPU" value={m?.cpu_pct ?? null} icon={Cpu} />
        <Meter label="RAM" value={m?.ram_pct ?? null} icon={MemoryStick} />
        <Meter label="DISK" value={m?.disk_pct ?? null} icon={HardDrive} />
      </div>
    </Link>
  );
}
