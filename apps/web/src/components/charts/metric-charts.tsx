"use client";

import { useId, useMemo } from "react";
import dynamic from "next/dynamic";
import { Cpu, HardDrive, MemoryStick, Network } from "lucide-react";
import { ChartCard } from "@/components/charts/chart-card";
import type { MetricsResponse } from "@/lib/api";
import { scaleNetwork, toRows } from "@/lib/chart-data";
import { formatDateTime, formatPct } from "@/lib/format";

const TimeChart = dynamic(
  () => import("@/components/charts/time-chart").then(module => module.TimeChart),
  { ssr: false, loading: () => <p className="text-sm text-muted">…</p> },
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

export function MetricCharts({ data, locale = "fr", firstMetric }: {
  data: Pick<MetricsResponse, "points" | "bucket_s" | "range">;
  locale?: "fr" | "en";
  firstMetric?: "cpu_pct" | "ram_pct" | "disk_pct";
}) {
  const en = locale === "en";
  const charts = firstMetric ? [...PERCENT_CHARTS].sort((a, b) =>
    Number(b.key + "_pct" === firstMetric) - Number(a.key + "_pct" === firstMetric)
  ) : PERCENT_CHARTS;
  const network = en ? [
    { ...NETWORK_SERIES[0], label: "Received" },
    { ...NETWORK_SERIES[1], label: "Sent" },
  ] : NETWORK_SERIES;
  const syncId = useId();
  const { rows, unit } = useMemo(() => scaleNetwork(toRows(data.points, data.bucket_s)), [data]);
  const latest = rows.at(-1);
  if (!latest) return null;

  const interval = data.bucket_s < 60 ? `${data.bucket_s} s` : `${data.bucket_s / 60} min`;
  return (
    <section aria-label={en ? "Metric history" : "Historique des mesures"} className="@container space-y-3">
      <div className="flex flex-wrap justify-between gap-2 text-xs text-muted">
        <span>{en ? `Averages over ${interval}` : `Moyennes par intervalle de ${interval}`}</span>
        <span>{en ? "Latest interval" : "Dernier intervalle"} · <time suppressHydrationWarning dateTime={new Date(latest.t).toISOString()}>{formatDateTime(latest.t, locale)}</time></span>
      </div>
      <div className="grid grid-cols-1 gap-4 @min-[45rem]:grid-cols-2">
        {charts.map(({ key, title: fr, color, icon }) => {
          const title = en ? { cpu: "CPU", ram: "Memory (RAM)", disk: "Disk" }[key] : fr;
          const values = rows.map(row => row[key]).filter(value => value !== null);
          const mean = values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
          const peak = values.length ? Math.max(...values) : null;
          return (
            <ChartCard key={key} title={title} icon={icon}
              current={<span style={{ color }}>{formatPct(latest[key])}</span>}
              footer={<>
                <span>{en ? "Average" : "Moyenne"} <strong className="font-mono text-text">{formatPct(mean)}</strong></span>
                <span>{en ? "Peak" : "Pic"} <strong className="font-mono text-text">{formatPct(peak)}</strong></span>
              </>}>
              <TimeChart locale={locale} rows={rows} range={data.range} syncId={syncId} unit="%" domain={[0, 100]}
                series={[{ key, label: title, color }]} />
            </ChartCard>
          );
        })}
        <ChartCard title={en ? "Network" : "Réseau"} current={unit} icon={Network}
          footer={network.map(({ key, label, color }) => (
            <span key={key} className="inline-flex items-center gap-2">
              <span className="size-2 rounded-full" style={{ backgroundColor: color }} />
              {label} <strong className="font-mono text-text">{latest[key]?.toFixed(1) ?? "—"}</strong>
            </span>
          ))}>
          <TimeChart locale={locale} rows={rows} range={data.range} syncId={syncId} unit={unit}
            domain={[0, "auto"]} series={[...network]} />
        </ChartCard>
      </div>
    </section>
  );
}
