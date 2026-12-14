"use client";

import { useState } from "react";
import { ArrowRight, RotateCcw } from "lucide-react";
import { MetricCharts } from "@/components/server-detail";
import type { MetricsResponse } from "@/lib/api";

const stages = [
  {
    label: "Activité normale", end: 36, action: "Simuler une surcharge",
    detail: "Le serveur traite les requêtes habituelles. Si le CPU dépasse 85 % pendant cinq minutes, Vigil signale un incident.",
    color: "text-success",
  },
  {
    label: "Incident critique", end: 72, action: "Rétablir le service",
    detail: "Le CPU dépasse 85 % depuis six minutes. La règle a déclenché une alerte après cinq minutes. La mémoire reste stable.",
    color: "text-danger",
  },
  {
    label: "Incident résolu", end: 108, action: "Rejouer la démo",
    detail: "La charge est revenue à la normale depuis six minutes. Après cinq minutes sans dépassement, Vigil a clôturé l’incident.",
    color: "text-success",
  },
] as const;

const start = Date.UTC(2026, 10, 30, 9);
const points = Array.from({ length: 109 }, (_, index) => {
  const busy = index > 36 && index <= 72;
  return {
    ts: new Date(start + index * 10_000).toISOString(),
    cpu_pct: (busy ? 94 : 32) + 3 * Math.sin(index * 0.7) + 2 * Math.cos(index * 1.9),
    ram_pct: 53 + 1.5 * Math.cos(index * 0.18),
    disk_pct: 38 + index * 0.012,
    load1: null,
    net_rx_bps: Math.round((busy ? 18 : 6) * 1e6 + 9e5 * Math.sin(index)),
    net_tx_bps: Math.round((busy ? 9 : 3) * 1e6 + 6e5 * Math.cos(index * 0.8)),
  };
});

export function DemoScenario() {
  const [step, setStep] = useState(0);
  const stage = stages[step];
  const data: MetricsResponse = {
    range: "1h", bucket_s: 10, points: points.slice(0, stage.end + 1),
    server: {
      id: "demo", name: "api-paris-01", os: "Ubuntu 24.04", ip: null, status: "online",
      revoked_at: null, last_seen_at: points[stage.end].ts,
    },
  };
  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-center justify-between gap-4">
        <div className="max-w-2xl space-y-2" aria-live="polite" aria-atomic="true">
          <p className="font-mono text-xs text-muted">{data.server.name} · {data.server.os} · Étape {step + 1} sur {stages.length}</p>
          <h1 className={`text-2xl font-semibold ${stage.color}`}>{stage.label}</h1>
          <p className="text-sm leading-6 text-muted">{stage.detail}</p>
        </div>
        <button type="button" className="inline-flex min-h-11 items-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-bg hover:brightness-110"
          onClick={() => setStep((step + 1) % stages.length)}>
          {stage.action}
          {step === stages.length - 1 ? <RotateCcw size={16} aria-hidden="true" /> : <ArrowRight size={16} aria-hidden="true" />}
        </button>
      </section>
      <MetricCharts data={data} />
    </div>
  );
}
