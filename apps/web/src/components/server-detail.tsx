"use client";

import { useId, useMemo, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { ArrowLeft, Cpu, HardDrive, MemoryStick, Network } from "lucide-react";
import { ChartCard } from "@/components/charts/chart-card";
import { OnlineBadge } from "@/components/servers/online-badge";
import { RangePicker } from "@/components/range-picker";
import { useMetrics } from "@/hooks/use-metrics";
import type { MetricsResponse, RangeKey } from "@/lib/api";
import { scaleNetwork, toRows } from "@/lib/chart-data";
import { formatDateTime, formatPct } from "@/lib/format";

const TimeChart = dynamic(
  () => import("@/components/charts/time-chart").then(module => module.TimeChart),
  { ssr: false, loading: () => <p className="text-sm text-muted">Chargement du graphique…</p> },
);

const PERCENT_CHARTS = [
  { title: "CPU", key: "cpu", color: "#78abff", icon: Cpu },
  { title: "Mémoire (RAM)", key: "ram", color: "#4ae176", icon: MemoryStick },
  { title: "Disque", key: "disk", color: "#f2c14e", icon: HardDrive },
] as const;

const NETWORK_SERIES = [
  { key: "rx", label: "Réception", color: "#adc6ff" },
  { key: "tx", label: "Émission", color: "#ffb4ab" },
] as const;

export function MetricCharts({ data }: { data: MetricsResponse }) {
  const syncId = useId();
  const { rows, unit } = useMemo(() => scaleNetwork(toRows(data.points, data.bucket_s)), [data]);
  const latest = rows.at(-1);
  if (!latest) {
    return (
      <p role="status" className="rounded-lg border border-border bg-surface p-5 text-sm text-muted">
        {data.server.last_seen_at
          ? "Aucune mesure sur cette période. Essayez une période plus longue."
          : "En attente du premier envoi. Vérifiez que l’agent est démarré sur ce serveur."}
      </p>
    );
  }

  const interval = data.bucket_s < 60 ? `${data.bucket_s} s` : `${data.bucket_s / 60} min`;
  return (
    <section aria-label="Historique des mesures" className="@container space-y-3">
      <div className="flex flex-wrap justify-between gap-2 text-xs text-muted">
        <span>Moyennes par intervalle de {interval}</span>
        <span>Dernier intervalle · <time suppressHydrationWarning dateTime={new Date(latest.t).toISOString()}>{formatDateTime(latest.t)}</time></span>
      </div>
      <div className="grid grid-cols-1 gap-4 @min-[45rem]:grid-cols-2">
        {PERCENT_CHARTS.map(({ key, title, color, icon }) => {
          const values = rows.map(row => row[key]).filter(value => value !== null);
          const mean = values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
          const peak = values.length ? Math.max(...values) : null;
          return (
            <ChartCard key={key} title={title} icon={icon}
              current={<span style={{ color }}>{formatPct(latest[key])}</span>}
              footer={<>
                <span>Moyenne <strong className="font-mono text-text">{formatPct(mean)}</strong></span>
                <span>Pic <strong className="font-mono text-text">{formatPct(peak)}</strong></span>
              </>}>
              <TimeChart rows={rows} range={data.range} syncId={syncId} unit="%" domain={[0, 100]}
                series={[{ key, label: title, color }]} />
            </ChartCard>
          );
        })}
        <ChartCard title="Réseau" current={unit} icon={Network}
          footer={NETWORK_SERIES.map(({ key, label, color }) => (
            <span key={key} className="inline-flex items-center gap-2">
              <span className="size-2 rounded-full" style={{ backgroundColor: color }} />
              {label} <strong className="font-mono text-text">{latest[key]?.toFixed(1) ?? "—"}</strong>
            </span>
          ))}>
          <TimeChart rows={rows} range={data.range} syncId={syncId} unit={unit}
            domain={[0, "auto"]} series={[...NETWORK_SERIES]} />
        </ChartCard>
      </div>
    </section>
  );
}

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
      {data?.range === range ? <MetricCharts data={data} /> : !missing && !error && (
        <p role="status" className="text-sm text-muted">Chargement des mesures…</p>
      )}
    </div>
  );
}
