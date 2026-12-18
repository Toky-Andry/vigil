"use client";

import { useWorkspaceAccess } from "@/components/shell/workspace-switcher";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Clock3,
  Cpu,
  Crosshair,
  Database,
  FlaskConical,
  Gauge,
  HardDrive,
  HeartPulse,
  Info,
  Layers,
  MemoryStick,
  Network,
  Percent,
  RefreshCw,
  Ruler,
  SlidersHorizontal,
  Target,
  Timer,
  TreeDeciduous,
  TrendingUp,
  TriangleAlert,
} from "lucide-react";
import { fetchServers, type ServerSummary } from "@/lib/api";
import { fetchAlertRules, type AlertRule } from "@/lib/settings-api";
import { ExperimentPanel, scenarioLabels } from "./experiment-panel";
import {
  fetchActiveTrials,
  type ActiveTrial,
  fetchMethodsSummary,
  type DetectionMethodKey,
  type MethodEvaluation,
  type MethodsSummary,
} from "@/lib/methods-api";

const METHOD_INFO: {
  key: DetectionMethodKey;
  title: string;
  kind: string;
  color: string;
  tile: string;
  icon: typeof Gauge;
  description: string;
  behavior: string;
  configuration: { text: string; icon: typeof Gauge }[];
}[] = [
  {
    key: "static",
    title: "Seuils fixes",
    kind: "Règles déterministes · API Node",
    color: "text-primary",
    tile: "bg-primary/10",
    icon: Gauge,
    description: "Compare directement chaque mesure à des limites configurées.",
    behavior:
      "Une règle se déclenche quand toutes les mesures de sa fenêtre dépassent le seuil et que la couverture attendue est suffisante.",
    configuration: [],
  },
  {
    key: "ewma",
    title: "EWMA",
    kind: "Référence adaptative · Service Python",
    color: "text-success",
    tile: "bg-success/10",
    icon: TrendingUp,
    description: "Repère un changement important par rapport au niveau habituel récent du serveur.",
    behavior:
      "La moyenne mobile évolue avec les mesures normales et se fige sur une métrique pendant l’anomalie. L’incident se résout après trois mesures normales.",
    configuration: [
      { text: "30 mesures de démarrage", icon: Activity },
      { text: "Alpha : 0,2", icon: Percent },
      { text: "Écart minimal : 12 points ou 4× la variation récente", icon: Ruler },
    ],
  },
  {
    key: "iforest",
    title: "Isolation Forest",
    kind: "Modèle multivarié · Service Python",
    color: "text-primary-strong",
    tile: "bg-primary-strong/10",
    icon: Network,
    description: "Cherche des combinaisons inhabituelles entre plusieurs mesures du même serveur.",
    behavior:
      "Le modèle apprend les mesures normales et analyse CPU, RAM, disque, charge système et réseau. L’incident se résout après cinq mesures normales.",
    configuration: [
      { text: "Au moins 100 mesures normales", icon: Database },
      { text: "150 arbres · contamination : 1 %", icon: TreeDeciduous },
      { text: "Jusqu’aux 2 000 mesures normales récentes", icon: Layers },
    ],
  },
  {
    key: "heartbeat",
    title: "Heartbeat",
    kind: "Disponibilité de l’agent · API Node",
    color: "text-warning",
    tile: "bg-warning/10",
    icon: HeartPulse,
    description: "Surveille le temps écoulé depuis le dernier contact de l’agent.",
    behavior:
      "L’incident s’ouvre après plus de 60 secondes de silence et se résout quand les mesures reprennent.",
    configuration: [{ text: "Vérification toutes les 10 secondes", icon: Timer }],
  },
];

const metricLabels: Record<string, string> = { cpu_pct: "CPU", ram_pct: "RAM", disk_pct: "Disque" };
const RULE_ICONS: Record<string, typeof Gauge> = { cpu_pct: Cpu, ram_pct: MemoryStick, disk_pct: HardDrive };

const CARD = "flex flex-col rounded-lg border border-border bg-surface p-5";
const ITEM = "flex items-start gap-2 text-xs leading-5 text-muted";

function percent(value: number | null): string {
  return value === null ? "—" : `${(value * 100).toFixed(1)} %`;
}

function metric(value: number | null, suffix: string): string {
  return value === null ? "—" : `${value.toFixed(2)} ${suffix}`;
}

function periodLabel(summary: MethodsSummary): string {
  if (!summary.period) return "Aucune période évaluée";
  const minutes = Math.max(1, Math.round(summary.period.days * 1440));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours} h`;
  return `${summary.period.days.toFixed(1)} jours`;
}

function SummaryTile({
  icon: Icon,
  label,
  value,
  note,
}: {
  icon: typeof Clock3;
  label: string;
  value: string;
  note: string;
}) {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-border bg-surface px-4 py-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-md bg-bg text-primary">
        <Icon size={16} aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="truncate font-mono text-base font-semibold">{value}</p>
        <p className="text-[10px] tracking-[0.12em] text-muted uppercase">{label}</p>
        <p className="mt-0.5 truncate text-[11px] text-muted/80">{note}</p>
      </div>
    </div>
  );
}

function MethodCard({
  item,
  stats,
  rules,
}: {
  item: (typeof METHOD_INFO)[number];
  stats: MethodEvaluation;
  rules: AlertRule[];
}) {
  const Icon = item.icon;
  const values = [
    { label: "Rappel événementiel", value: percent(stats.recall), Icon: Target },
    { label: "Précision événementielle", value: percent(stats.event_precision), Icon: Crosshair },
    { label: "Délai moyen", value: metric(stats.mean_detection_delay_s, "s"), Icon: Timer },
    { label: "Non attribués / jour-serveur", value: metric(stats.false_alerts_per_day, "/j"), Icon: TriangleAlert },
  ];
  const ratio =
    stats.eligible_experiments > 0
      ? Math.round((stats.detected_experiments / stats.eligible_experiments) * 100)
      : 0;

  return (
    <article className={CARD}>
      <header className="flex items-start gap-3">
        <span className={`grid size-10 shrink-0 place-items-center rounded-lg ${item.tile} ${item.color}`}>
          <Icon size={19} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2 className="font-semibold">{item.title}</h2>
          <p className="mt-0.5 font-mono text-[10px] tracking-[0.08em] text-muted uppercase">{item.kind}</p>
        </div>
      </header>

      <div className="mt-4">
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-[10px] tracking-[0.1em] text-muted uppercase">Essais détectés</p>
          <p className="font-mono text-xs">
            <span className={stats.detected_experiments > 0 ? "text-success" : "text-muted"}>
              {stats.detected_experiments}
            </span>
            <span className="text-muted">/{stats.eligible_experiments}</span>
          </p>
        </div>
        <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-border/50">
          <div
            className={`h-full rounded-full ${stats.detected_experiments > 0 ? "bg-success" : "bg-muted/30"}`}
            style={{ width: `${ratio}%` }}
          />
        </div>
      </div>

      <p className="mt-4 text-sm leading-6 text-muted">{item.description}</p>
      <p className="mt-2 text-sm leading-6">{item.behavior}</p>

      <div className="mt-5 grid grid-cols-2 gap-2.5">
        {values.map(({ label, value, Icon: StatIcon }) => (
          <div key={label} className="rounded-md border border-border/70 bg-bg/60 p-3">
            <p className="flex items-center gap-1.5 text-[10px] tracking-[0.06em] text-muted uppercase">
              <StatIcon size={12} className="shrink-0 text-primary" aria-hidden="true" />
              {label}
            </p>
            <p className="mt-1.5 font-mono text-base font-semibold">{value}</p>
          </div>
        ))}
      </div>

      <div className="mt-5 border-t border-border pt-4">
        <p className="flex items-center gap-1.5 text-[10px] tracking-[0.12em] text-muted uppercase">
          <SlidersHorizontal size={12} aria-hidden="true" />
          {item.key === "static" ? "Règles actives" : "Paramètres par défaut"}
        </p>
        <ul className="mt-2 space-y-1.5">
          {item.key === "static" &&
            (rules.length ? (
              rules.map((r) => {
                const RuleIcon = RULE_ICONS[r.metric] ?? SlidersHorizontal;
                return (
                  <li key={r.id} className={ITEM}>
                    <RuleIcon size={12} className="mt-0.5 shrink-0 text-primary/80" aria-hidden="true" />
                    <span>
                      {metricLabels[r.metric] ?? r.metric} {r.operator} {r.threshold} % pendant {r.duration_s} s
                    </span>
                  </li>
                );
              })
            ) : (
              <li className={ITEM}>
                <Info size={12} className="mt-0.5 shrink-0 text-muted" aria-hidden="true" />
                Aucune règle active
              </li>
            ))}
          {item.configuration.map((line) => {
            const LineIcon = line.icon;
            return (
              <li key={line.text} className={ITEM}>
                <LineIcon size={12} className="mt-0.5 shrink-0 text-primary/80" aria-hidden="true" />
                <span>{line.text}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </article>
  );
}

export function MethodsView() {
  const { canEdit } = useWorkspaceAccess();
  const [data, setData] = useState<{
    summary: MethodsSummary;
    servers: ServerSummary[];
    active: ActiveTrial[];
    rules: AlertRule[];
  } | null>(null);
  const summary = data?.summary;
  const [error, setError] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);
  const reload = useCallback(() => setRefresh((current) => current + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    Promise.all([fetchMethodsSummary(signal), fetchServers(signal), fetchActiveTrials(signal), fetchAlertRules(signal)])
      .then(([summary, servers, active, rules]) => {
        if (signal.aborted) return;
        setData({ summary, servers, active, rules });
        setError(null);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setError(cause instanceof Error ? cause.message : "Impossible de charger l’évaluation");
        }
      });
    return () => controller.abort();
  }, [refresh]);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[10px] tracking-[0.16em] text-primary uppercase">Méthodes de détection</p>
          <h1 className="mt-2 flex items-center gap-2.5 text-2xl font-semibold">
            <span className="grid size-8 shrink-0 place-items-center rounded-md bg-primary/10 text-primary">
              <FlaskConical size={18} aria-hidden="true" />
            </span>
            Évaluation des détections
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-muted">
            Compare les seuils fixes, EWMA et Isolation Forest à partir des expériences enregistrées dans Vigil.
          </p>
        </div>
        <button
          type="button"
          onClick={reload}
          className="inline-flex items-center gap-2 rounded-md border border-border bg-surface px-3 py-2 text-sm transition-colors hover:border-primary"
        >
          <RefreshCw size={15} aria-hidden="true" /> Actualiser
        </button>
      </div>

      {canEdit && data && <ExperimentPanel servers={data.servers} active={data.active} reload={reload} />}

      {summary && (
        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          <SummaryTile
            icon={Database}
            label="Expériences terminées"
            value={String(summary.experiment_count)}
            note="fenêtres d’injection"
          />
          <SummaryTile icon={Clock3} label="Période observée" value={periodLabel(summary)} note="premier au dernier essai" />
          <SummaryTile
            icon={Layers}
            label="Méthodes comparées"
            value={String(METHOD_INFO.length)}
            note="seuils, EWMA, forêt, heartbeat"
          />
        </div>
      )}

      {error && (
        <p className="mt-6 rounded-lg border border-danger/40 bg-danger/10 p-4 text-sm text-danger">
          Impossible de charger les résultats : {error}
        </p>
      )}
      {!summary && !error && <p className="mt-6 text-sm text-muted">Chargement des résultats…</p>}

      {summary && summary.experiment_count === 0 && (
        <div className="mt-6 rounded-lg border border-border bg-surface p-6">
          <h2 className="font-semibold">Comment lire cette page</h2>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-muted">
            Les réglages de chaque méthode sont affichés ci-dessous. Pour remplir les indicateurs, enregistre et
            termine une expérience de panne, puis utilise Actualiser.
          </p>
        </div>
      )}

      {summary && summary.experiment_count > 0 && (
        <div className="mt-5 flex items-start gap-2 rounded-md border border-border/70 bg-bg/40 p-3 text-xs leading-5 text-muted">
          <Info size={14} className="mt-0.5 shrink-0 text-primary" aria-hidden="true" />
          <p>
            Le rappel porte sur les essais applicables à chaque méthode. Pour un arrêt de l’agent, seul Heartbeat est
            évalué. Une alerte système Isolation Forest indique une anomalie multivariée sur le serveur.
          </p>
        </div>
      )}

      {summary && (
        <div className="mt-5 grid gap-4 xl:grid-cols-2">
          {METHOD_INFO.map((item) => (
            <MethodCard key={item.key} item={item} stats={summary.methods[item.key]} rules={data.rules} />
          ))}
        </div>
      )}

      {summary && summary.scenarios.length > 0 && (
        <section className="mt-6 rounded-lg border border-border bg-surface p-4 sm:p-5">
          <div className="flex items-center gap-2.5">
            <span className="grid size-8 shrink-0 place-items-center rounded-md bg-primary/10 text-primary">
              <Layers size={16} aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-semibold">Résultats par scénario</h2>
              <p className="mt-0.5 text-xs text-muted">
                Nombre d’expériences détectées sur le nombre terminé pour ce scénario.
              </p>
            </div>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-bg/40 text-[10px] tracking-[0.12em] text-muted uppercase">
                  <th className="px-3 py-3 font-medium">Scénario</th>
                  <th className="px-3 py-3 font-medium">Essais</th>
                  {METHOD_INFO.map((method) => {
                    const MethodIcon = method.icon;
                    return (
                      <th key={method.key} className="px-3 py-3 font-medium">
                        <span className="inline-flex items-center gap-1.5">
                          <MethodIcon size={12} className={method.color} aria-hidden="true" />
                          {method.title}
                        </span>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {summary.scenarios.map((scenario) => (
                  <tr
                    key={scenario.scenario}
                    className="border-b border-border/70 transition-colors last:border-0 hover:bg-bg/40"
                  >
                    <td className="px-3 py-3 font-medium">{scenarioLabels[scenario.scenario] ?? scenario.scenario}</td>
                    <td className="px-3 py-3 font-mono text-muted">{scenario.experiment_count}</td>
                    {METHOD_INFO.map((method) => {
                      const value = scenario.methods[method.key];
                      return (
                        <td key={method.key} className="px-3 py-3">
                          {value === null ? (
                            <span className="font-mono text-xs text-muted/60">—</span>
                          ) : (
                            <span
                              className={`inline-flex min-w-14 items-center justify-center rounded border px-2 py-0.5 font-mono text-xs ${
                                value > 0
                                  ? "border-success/30 bg-success/10 text-success"
                                  : "border-border bg-bg text-muted"
                              }`}
                            >
                              {value}/{scenario.experiment_count}
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {summary && (
        <p className="mt-4 flex items-start gap-2 text-xs leading-5 text-muted">
          <Info size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>
            La précision mesure la part des incidents attribués à un essai du même serveur, pour la métrique attendue
            ou le signal système d’Isolation Forest. Les incidents non attribués sont comptés entre le premier et le
            dernier essai applicable de chaque serveur. Un tiret indique une mesure indisponible ou sans objet.
          </span>
        </p>
      )}
    </>
  );
}
