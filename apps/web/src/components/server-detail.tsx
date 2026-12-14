"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { MetricCharts } from "@/components/charts/metric-charts";
import { OnlineBadge } from "@/components/servers/online-badge";
import { RangePicker } from "@/components/range-picker";
import { useMetrics } from "@/hooks/use-metrics";
import type { RangeKey } from "@/lib/api";
import { formatDateTime } from "@/lib/format";

export function ServerDetail({ id }: { id: string }) {
  const [range, setRange] = useState<RangeKey>("1h");
  const [retry, setRetry] = useState(0);
  const { data: result, error } = useMetrics(id, range, retry);
  const missing = result === "not_found";
  const data = result && !missing && result.server.id === id ? result : null;
  const server = data?.server;

  return (
    <div className="space-y-5">
      <Link href="/servers" className="inline-flex items-center gap-2 text-sm text-primary hover:underline">
        <ArrowLeft size={16} aria-hidden="true" /> Serveurs
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold wrap-anywhere">{missing ? "Serveur introuvable" : server?.name ?? "Serveur"}</h1>
          {server && <OnlineBadge status={server.status} />}
        </div>
        {!missing && <RangePicker value={range} onChange={setRange} />}
      </div>
      {server && (
        <dl className="flex flex-wrap gap-x-8 gap-y-3 border-y border-border py-4 text-sm wrap-anywhere">
          <div><dt className="text-xs text-muted">Adresse IP</dt><dd className="font-mono">{server.ip ?? "—"}</dd></div>
          <div><dt className="text-xs text-muted">Système</dt><dd>{server.os ?? "—"}</dd></div>
          <div><dt className="text-xs text-muted">Dernier contact</dt>
            <dd>{server.last_seen_at ? formatDateTime(Date.parse(server.last_seen_at)) : "Aucun"}</dd>
          </div>
        </dl>
      )}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {data?.range === range ? "Actualisation interrompue. Les données affichées peuvent être anciennes." : "Impossible de charger les mesures."}{" "}
          <button type="button" onClick={() => setRetry(count => count + 1)} className="underline">Réessayer</button>
        </p>
      )}
      {data?.range === range ? data.points.length ? <MetricCharts data={data} /> : (
          <p role="status" className="rounded-lg border border-border bg-surface p-5 text-sm text-muted">
            {data.server.last_seen_at
              ? "Aucune mesure sur cette période. Essayez une période plus longue."
              : "En attente du premier envoi. Vérifiez que l’agent est démarré sur ce serveur."}
          </p>
      ) : !missing && !error && (
        <p role="status" className="text-sm text-muted">Chargement des mesures…</p>
      )}
    </div>
  );
}
