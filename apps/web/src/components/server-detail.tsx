"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { ArrowLeft, Cpu, HardDrive, MemoryStick, Network } from "lucide-react";
import { ChartCard } from "@/components/charts/chart-card";
import { OnlineBadge } from "@/components/servers/online-badge";
import { RangePicker } from "@/components/range-picker";
import { useMetrics } from "@/hooks/use-metrics";
import type { RangeKey } from "@/lib/api";
import { lastValue, scaleNetwork, toRows } from "@/lib/chart-data";
import { formatDateTime, formatPct } from "@/lib/format";

const TimeChart = dynamic(
  () => import("@/components/charts/time-chart").then((module) => module.TimeChart),
  { ssr: false, loading: () => null },
);

const PERCENT_CHARTS = [
  { title: "CPU", key: "cpu", color: "#4d8eff", icon: Cpu },
  { title: "Mémoire (RAM)", key: "ram", color: "#4ae176", icon: MemoryStick },
  { title: "Disque", key: "disk", color: "#ffb3ad", icon: HardDrive },
] as const;

const NETWORK_SERIES = [
  { key: "rx", label: "Réception", color: "#adc6ff" },
  { key: "tx", label: "Émission", color: "#ffb4ab" },
] as const;

export function ServerDetail({ id }: { id: string }) {
  const [range, setRange] = useState<RangeKey>("1h");
  const { data: result, error } = useMetrics(id, range);
  const missing = result === "not_found";
  const data = missing ? null : result;
  const base = useMemo(() => (data ? toRows(data.points, data.bucket_s) : []), [data]);
  const { rows, unit } = useMemo(() => scaleNetwork(base), [base]);
  const net = (k: "rx" | "tx") => (lastValue(rows, k) ?? 0).toFixed(1);

  return (
    <>
      <Link href="/servers" className="inline-flex items-center gap-2 text-sm text-primary hover:underline">
        <ArrowLeft size={16} aria-hidden="true" /> Serveurs
      </Link>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold wrap-anywhere">{missing ? "Serveur introuvable" : data?.server.name ?? "Serveur"}</h1>
          {data && <OnlineBadge status={data.server.status} />}
        </div>
        {!missing && <RangePicker value={range} onChange={setRange} />}
      </div>
      {data && (
        <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-2 text-sm">
          <div><dt className="text-muted">Adresse IP</dt><dd>{data.server.ip ?? "—"}</dd></div>
          <div><dt className="text-muted">Système</dt><dd>{data.server.os ?? "—"}</dd></div>
          <div><dt className="text-muted">Dernier contact</dt>
            <dd>{data.server.last_seen_at ? formatDateTime(Date.parse(data.server.last_seen_at)) : "Aucun"}</dd>
          </div>
        </dl>
      )}

      {error && !data && <p className="mt-6 text-sm text-danger">Erreur : {error}</p>}
      {!missing && !data && !error && <p className="mt-6 text-sm text-muted">Chargement…</p>}
      {data && rows.length === 0 && (
        <p className="mt-6 text-sm text-muted">Aucune mesure sur cette période.</p>
      )}

      {rows.length > 0 && (
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          {PERCENT_CHARTS.map((c) => (
            <ChartCard key={c.key} title={c.title} current={formatPct(lastValue(rows, c.key))} icon={c.icon}>
              <TimeChart
                rows={rows}
                range={range}
                unit="%"
                domain={[0, 100]}
                series={[{ key: c.key, label: c.title, color: c.color }]}
              />
            </ChartCard>
          ))}
          <ChartCard title="Réseau" current={`↓ ${net("rx")} · ↑ ${net("tx")} ${unit}`} icon={Network}>
            <TimeChart
              rows={rows}
              range={range}
              unit={unit}
              domain={[0, "auto"]}
              series={[...NETWORK_SERIES]}
            />
          </ChartCard>
        </div>
      )}
    </>
  );
}
