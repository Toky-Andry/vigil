"use client";

import { useWorkspaceAccess } from "@/components/shell/workspace-switcher";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { OAuthActions } from "@/components/auth/oauth-actions";
import { AccountDeletion } from "./account-deletion";
import { WorkspaceMembers } from "./workspace-members";
import { NotificationPreferences } from "./notification-preferences";
import {
  BellRing,
  Check,
  CircleHelp,
  Cpu,
  HardDrive,
  MemoryStick,
  RefreshCw,
  Settings2,
  UserRound,
} from "lucide-react";
import { fetchAlertRules, fetchApiHealth, saveAlertRule, type AlertRule } from "@/lib/settings-api";

const METRICS: Record<string, string> = { cpu_pct: "CPU", ram_pct: "RAM", disk_pct: "Disque" };
const METRIC_ICONS: Record<string, typeof Cpu> = { cpu_pct: Cpu, ram_pct: MemoryStick, disk_pct: HardDrive };
const SEVERITIES = { info: "Information", warning: "Avertissement", critical: "Critique" };
const SEVERITY_TONES = {
  info: "border-border text-muted",
  warning: "border-warning/30 bg-warning/10 text-warning",
  critical: "border-danger/30 bg-danger/10 text-danger",
};
const FIELD = "mt-1.5 h-9 w-full rounded-md border border-border bg-bg px-2.5 text-sm text-text outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/15";
const LABEL = "font-mono text-[10px] tracking-[0.12em] text-muted uppercase";
const CARD = "overflow-hidden rounded-xl border border-border bg-surface/50";
const CARD_HEAD = "flex flex-wrap items-start justify-between gap-3 border-b border-border px-5 py-4";
const CARD_BODY = "px-5 py-4";

type Edit = Pick<AlertRule, "threshold" | "duration_s" | "severity" | "revision">;
type SaveState = { id: string; status: "saving" | "saved" } | { id: string; status: "error"; message: string };

function formatDuration(value: number) {
  if (!Number.isFinite(value) || value <= 0) return "—";
  const minutes = Math.floor(value / 60);
  const seconds = value % 60;
  if (minutes === 0) return `${seconds} s`;
  return seconds ? `${minutes} min ${seconds} s` : `${minutes} min`;
}

function RuleEditor({ rule, saveState, busy, onSave }: {
  rule: AlertRule;
  saveState: SaveState | null;
  busy: boolean;
  onSave: (id: string, edit: Edit) => Promise<void>;
}) {
  const [threshold, setThreshold] = useState(String(rule.threshold));
  const [duration, setDuration] = useState(String(rule.duration_s));
  const [severity, setSeverity] = useState(rule.severity);
  const metric = METRICS[rule.metric];
  const Icon = METRIC_ICONS[rule.metric] ?? BellRing;
  const dirty = threshold === "" || duration === "" || Number(threshold) !== rule.threshold
    || Number(duration) !== rule.duration_s || severity !== rule.severity;
  const state = saveState?.id === rule.id ? saveState : null;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !dirty) return;
    void onSave(rule.id, { threshold: Number(threshold), duration_s: Number(duration), severity, revision: rule.revision });
  }

  if (!metric || ![">", "<"].includes(rule.operator)) {
    return (
      <article className={CARD}>
        <div className={CARD_HEAD}>
          <div className="flex items-center gap-2.5">
            <span className="grid size-8 place-items-center rounded-lg bg-primary/10 text-primary">
              <Icon size={16} aria-hidden="true" />
            </span>
            <h3 className="text-sm font-semibold">{rule.name}</h3>
          </div>
        </div>
        <p className={`${CARD_BODY} font-mono text-xs text-muted`}>
          {rule.metric} {rule.operator} {rule.threshold} · {rule.duration_s} s · {SEVERITIES[rule.severity]}
        </p>
      </article>
    );
  }

  return (
    <form
      onSubmit={submit}
      aria-labelledby={rule.id}
      className="flex flex-col rounded-xl border border-border bg-surface/60 p-4 transition-colors focus-within:border-primary/40"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
            <Icon size={16} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h3 id={rule.id} className="truncate text-sm font-semibold">{rule.name || metric}</h3>
            <p className="mt-0.5 font-mono text-[10px] text-muted">
              {rule.operator} {rule.threshold} % · {formatDuration(rule.duration_s)}
            </p>
          </div>
        </div>
        <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[9.5px] tracking-[0.08em] uppercase ${SEVERITY_TONES[rule.severity]}`}>
          <span className="size-1.5 rounded-full bg-current" />
          {SEVERITIES[rule.severity]}
        </span>
      </div>

      <fieldset disabled={state?.status === "saving"} className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="min-w-0">
          <span className={LABEL}>Seuil {metric} (%)</span>
          <span className="relative block">
            <span aria-hidden="true" className="pointer-events-none absolute top-3 left-2.5 font-mono text-xs text-muted">
              {rule.operator}
            </span>
            <input
              className={`${FIELD} pl-7 font-mono`}
              type="number"
              min="0"
              max="100"
              step="any"
              required
              value={threshold}
              onChange={(event) => setThreshold(event.target.value)}
            />
          </span>
        </label>
        <label className="min-w-0">
          <span className={LABEL}>Durée (s)</span>
          <input
            className={`${FIELD} font-mono`}
            type="number"
            min="1"
            max={2147483647}
            step="1"
            required
            value={duration}
            onChange={(event) => setDuration(event.target.value)}
          />
        </label>
        <label className="min-w-0 sm:col-span-2">
          <span className={LABEL}>Sévérité</span>
          <select
            className={FIELD}
            value={severity}
            onChange={(event) => setSeverity(event.target.value as AlertRule["severity"])}
          >
            {Object.entries(SEVERITIES).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
      </fieldset>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
        <span className="font-mono text-[10px] text-muted">
          {metric} {rule.operator} {threshold || "—"} % pendant {formatDuration(Number(duration))}
        </span>
        <div className="flex items-center gap-2">
          {state?.status === "saved" && !dirty && (
            <span role="status" className="inline-flex items-center gap-1 text-[11px] text-success">
              <Check size={13} aria-hidden="true" /> Enregistré
            </span>
          )}
          <button
            type="submit"
            disabled={!dirty || busy}
            className="h-8 rounded-md bg-primary-strong px-3 text-xs font-semibold text-bg transition-[filter] hover:brightness-110 disabled:opacity-40"
          >
            {state?.status === "saving" ? "Enregistrement…" : "Enregistrer"}
          </button>
        </div>
      </div>
      {state?.status === "error" && <p role="alert" className="mt-2 text-xs text-danger">{state.message}</p>}
    </form>
  );
}

export function SettingsView() {
  const { canEdit } = useWorkspaceAccess();
  const [rules, setRules] = useState<AlertRule[] | null>(null);
  const [apiOnline, setApiOnline] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saveState, setSaveState] = useState<SaveState | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    fetchAlertRules(signal).then((loaded) => {
      if (!signal.aborted) setRules(loaded);
    }).catch(() => {
      if (!signal.aborted) setError("Impossible de charger les règles. Réessayez avec Actualiser.");
    }).finally(() => {
      if (!signal.aborted) setLoading(false);
    });
    fetchApiHealth(signal).then((online) => {
      if (!signal.aborted) setApiOnline(online);
    }).catch(() => {
      if (!signal.aborted) setApiOnline(false);
    });
    return () => controller.abort();
  }, [refresh]);

  function reload() {
    setLoading(true);
    setApiOnline(null);
    setError(null);
    setSaveState(null);
    setRefresh((value) => value + 1);
  }

  async function save(id: string, edit: Edit) {
    setSaveState({ id, status: "saving" });
    try {
      const updated = await saveAlertRule(id, edit);
      setRules((current) => current?.map((rule) => rule.id === id ? updated : rule) ?? null);
      setSaveState({ id, status: "saved" });
    } catch (cause) {
      let message = "Impossible d’enregistrer la règle.";
      if (cause instanceof TypeError) message = "Impossible de joindre l’API. Vérifiez la connexion puis réessayez.";
      else if (cause instanceof Error) message = cause.message;
      setSaveState({ id, status: "error", message });
    }
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
        <div>
          <p className="inline-flex items-center gap-1.5 font-mono text-[10px] tracking-[0.16em] text-muted uppercase">
            <Settings2 size={12} aria-hidden="true" />
            Espace de travail
          </p>
          <h1 className="mt-2 text-xl font-semibold sm:text-2xl">Paramètres</h1>
          <p className="mt-1 text-sm text-muted">Compte, membres et règles de détection fixes.</p>
        </div>

        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] tracking-[0.12em] uppercase">
            <span className={`size-1.5 rounded-full ${apiOnline === null ? "bg-muted/50" : apiOnline ? "bg-success" : "bg-danger"}`} />
            <span className={apiOnline === false ? "text-danger" : "text-muted"}>
              {apiOnline === null ? "Vérification" : apiOnline ? "API en ligne" : "API hors ligne"}
            </span>
          </span>
          <button
            type="button"
            onClick={reload}
            disabled={loading || saveState?.status === "saving"}
            className="inline-flex h-8 items-center gap-2 rounded-md border border-border bg-surface px-3 text-xs text-muted transition-colors hover:border-primary hover:text-text disabled:opacity-50"
          >
            <RefreshCw size={13} className={loading ? "animate-spin" : undefined} aria-hidden="true" />
            Actualiser
          </button>
        </div>
      </header>

      <section id="account" className={CARD}>
        <div className={CARD_HEAD}>
          <div>
            <h2 id="account-title" className="flex items-center gap-2 text-sm font-semibold">
              <UserRound size={15} className="text-primary" aria-hidden="true" />
              Mon compte
            </h2>
            <p className="mt-1 text-xs text-muted">Connexions Google et GitHub, et suppression définitive du compte.</p>
          </div>
        </div>
        <div className={`${CARD_BODY} space-y-3`}>
          <OAuthActions mode="link" />
          <AccountDeletion />
        </div>
      </section>

      <NotificationPreferences />
      <WorkspaceMembers />

      <section className={CARD}>
        <div className={CARD_HEAD}>
          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <BellRing size={15} className="text-primary" aria-hidden="true" />
              Règles d’alerte fixes
            </h2>
            <p className="mt-1 text-xs text-muted">
              Les règles enregistrées s’appliquent au prochain cycle de détection, toutes les 10 secondes.
            </p>
          </div>
          {rules && rules.length > 0 && (
            <span className="font-mono text-[10px] tracking-[0.12em] text-muted uppercase">
              {rules.length} règle{rules.length > 1 ? "s" : ""}
            </span>
          )}
        </div>
        <div className={CARD_BODY}>
          {error && <p role="alert" className="text-xs text-danger">{error}</p>}
          {!rules && !error && <p className="text-sm text-muted">Chargement des règles…</p>}
          {rules?.length === 0 && <p className="text-sm text-muted">Aucune règle active.</p>}
          {rules && rules.length > 0 && (
            <fieldset disabled={!canEdit} className="grid min-w-0 gap-3 md:grid-cols-2 xl:grid-cols-3">
              {rules.map((rule) => (
                <RuleEditor key={`${rule.id}-${rule.revision}`} rule={rule} saveState={saveState}
                  busy={loading || saveState?.status === "saving"} onSave={save} />
              ))}
            </fieldset>
          )}
        </div>
      </section>

      <aside className="flex items-start gap-3 rounded-xl border border-border bg-surface/30 p-4 text-xs text-muted">
        <CircleHelp size={15} className="mt-0.5 shrink-0 text-primary" aria-hidden="true" />
        <p>
          Les paramètres EWMA et Isolation Forest se règlent dans le service Python.{" "}
          <Link href="/methods" className="font-medium text-primary hover:underline">Voir les méthodes de détection</Link>.
        </p>
      </aside>
    </div>
  );
}
