"use client";

import { useState } from "react";
import { ArrowRight, RotateCcw, Server, ChevronDown } from "lucide-react";
import { MetricCharts } from "@/components/charts/metric-charts";
import { servers, simulations } from "@/lib/demo-data";
import { VisitButton } from "./experience/city-visit";
import { regions } from "@/lib/regions";
import type { Locale } from "@/lib/landing-copy";

const colors = ["#67e8f9", "#ff8d98", "#4ae176"];

export function DemoScenario({ locale }: { locale: Locale }) {
  const en = locale === "en";
  const [selected, select] = useState(0);
  const [steps, setSteps] = useState(() => servers.map(() => 0));
  const server = servers[selected];
  const step = steps[selected];
  const points = simulations[selected][step];
  const latest = points[points.length - 1];
  const labels = en ? ["Normal", "Critical", "Resolved"] : ["Normal", "Critique", "Résolu"];
  const actions = en ? ["Simulate overload", "Restore service", "Replay demo"]
    : ["Simuler une surcharge", "Rétablir le service", "Rejouer la démo"];
  const threshold = server.threshold + " %";
  const duration = server.minutes + " min";
  const details = en ? [
    `An alert opens if usage exceeds ${threshold} for ${duration}. Simulate a spike to see the impact.`,
    `Usage has exceeded ${threshold} for ${server.minutes + 1} minutes. The alert opened after ${duration}.`,
    `Usage is back below ${threshold}. The incident closed after ${duration} in the normal range.`,
  ] : [
    `Une alerte se déclenche au-dessus de ${threshold} pendant ${duration}. Simulez une surcharge pour observer son effet.`,
    `Le seuil de ${threshold} est dépassé depuis ${server.minutes + 1} minutes. L’alerte s’est déclenchée après ${duration}.`,
    `La mesure est repassée sous ${threshold}. L’incident a été clôturé après ${duration} de retour à la normale.`,
  ];
  const active = steps.filter(value => value === 1).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">{en ? "Server overview" : "Vue des serveurs"}</h1>
        <span className={`font-mono text-xs ${active ? "text-danger" : "text-success"}`}>
          {active} {en ? active === 1 ? "open incident" : "open incidents" : active > 1 ? "incidents ouverts" : "incident ouvert"}
        </span>
      </div>
      <div role="group" aria-label={en ? "Select a server" : "Choisir un serveur"} className="grid gap-2 md:grid-cols-3">
        {servers.map(({ name, metric, label }, i) => {
          const phase = steps[i];
          const samples = simulations[i][phase];
          const line = samples.map((p, j) => `${j * 100 / (samples.length - 1)},${30 - (p[metric] ?? 0) * 0.28}`).join(" ");
          return (
            <button key={name} type="button" aria-pressed={i === selected} onClick={() => select(i)}
              className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-left hover:bg-surface aria-pressed:border-primary aria-pressed:bg-primary/10 md:p-4">
              <span className="space-y-1">
                <span className="flex items-center gap-2 font-mono text-xs font-semibold sm:text-sm"><Server size={14} aria-hidden />{name}</span>
                <span className="block text-xs text-muted">{label[en ? 1 : 0]} {samples.at(-1)?.[metric]?.toFixed(1)} % · <span style={{ color: colors[phase] }}>{labels[phase]}</span></span>
              </span>
              <svg aria-hidden viewBox="0 0 100 32" className="w-16 shrink-0 lg:w-24">
                <polyline fill="none" stroke={colors[phase]} strokeWidth="2" points={line} />
              </svg>
            </button>
          );
        })}
      </div>
      <section className="flex flex-wrap items-center justify-between gap-4 border-y border-border py-5">
        <div className="max-w-2xl space-y-2" aria-live="polite" aria-atomic="true">
          <p className="font-mono text-xs text-muted">{server.name} · {en ? "Step" : "Étape"} {step + 1}/3</p>
          <h2 className="text-xl font-semibold" style={{ color: colors[step] }}>
            {server.label[en ? 1 : 0]} · {labels[step]}
          </h2>
          <p className="text-sm leading-6 text-muted">{details[step]}</p>
          <VisitButton locale={locale} region={regions.find(r => r.name === ["Paris", "Londres", "Berlin"][selected])!} metrics={{server:server.name,
            cpu:latest.cpu_pct!,ram:latest.ram_pct!,disk:latest.disk_pct!,critical:step===1}} />
        </div>
        <button type="button" className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-bg hover:brightness-110"
          onClick={() => setSteps(prev => prev.map((value, i) => i === selected ? (value + 1) % 3 : value))}>
          {actions[step]}
          {step === 2 ? <RotateCcw size={16} aria-hidden /> : <ArrowRight size={16} aria-hidden />}
        </button>
      </section>
      <details className="group rounded-lg border border-border px-4 text-sm">
        <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 text-primary">
          {en ? "Incident history and detection methods" : "Historique et méthodes de détection"}
          <ChevronDown size={16} className="shrink-0 group-open:rotate-180" aria-hidden />
        </summary>
        <ol className="mb-4 flex flex-wrap gap-4 border-b border-border pb-4 font-mono text-xs">
          {labels.slice(0, step + 1).map((label, i) => (
            <li key={label} style={{ color: colors[i] }}>+{[0, 6 + server.minutes, 7 + 2 * server.minutes][i]} min · {label}</li>
          ))}
        </ol>
        <div className="grid gap-4 pb-4 text-muted md:grid-cols-3">
          <p><strong className="block text-text">{en ? "Static rule · simulated" : "Seuil fixe · simulé"}</strong>{server.label[en ? 1 : 0]} &gt; {threshold} · {duration}</p>
          <p><strong className="block text-text">EWMA</strong>{en ? "Compares a reading to a moving baseline." : "Compare la mesure à une moyenne qui évolue avec la charge."}</p>
          <p><strong className="block text-text">Isolation Forest</strong>{en ? "Looks for unusual combinations of metrics." : "Repère les combinaisons inhabituelles de mesures."}</p>
        </div>
        <p className="pb-4 text-xs text-muted">{en ? "The demo simulates the static rule only. The Python detectors run in the full app." : "Seul le seuil fixe est simulé. Les détecteurs Python fonctionnent dans l’application complète."}</p>
      </details>
      <MetricCharts locale={locale} firstMetric={server.metric} data={{ range: "1h", bucket_s: 10, points }} />
    </div>
  );
}
