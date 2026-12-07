"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { OAuthActions } from "@/components/auth/oauth-actions";
import { AccountDeletion } from "./account-deletion";
import { WorkspaceMembers } from "./workspace-members";
import { BellRing, CircleHelp, RefreshCw, Settings2, UserRound } from "lucide-react";
import { fetchAlertRules, fetchApiHealth, saveAlertRule, type AlertRule } from "@/lib/settings-api";

const METRICS: Record<string, string> = { cpu_pct: "CPU", ram_pct: "RAM", disk_pct: "Disque" };
const SEVERITIES = { info: "Information", warning: "Avertissement", critical: "Critique" };
const INPUT = "mt-1.5 w-full rounded-md border border-border bg-bg px-3 py-2 text-sm text-text focus:border-primary";
type Edit = Pick<AlertRule, "threshold" | "duration_s" | "severity" | "revision">;
type SaveState = { id: string; status: "saving" | "saved" } | { id: string; status: "error"; message: string };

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
      <article className="rounded-lg border border-border bg-surface p-4">
        <h3 className="font-semibold">{rule.name}</h3>
        <p className="mt-2 text-sm text-muted">{rule.metric} {rule.operator} {rule.threshold} · {rule.duration_s} s · {SEVERITIES[rule.severity]}</p>
      </article>
    );
  }

  return (
    <form onSubmit={submit} aria-labelledby={rule.id} className="rounded-lg border border-border bg-surface p-5">
      <h3 id={rule.id} className="mb-4 font-semibold">{rule.name || metric}</h3>
      <fieldset disabled={state?.status === "saving"} className="grid grid-cols-2 gap-4">
        <label className="text-sm text-muted">
          Seuil {metric} (%)
          <span className="relative block">
            <span aria-hidden="true" className="pointer-events-none absolute left-3 top-3.5 font-mono">{rule.operator}</span>
            <input className={`${INPUT} pl-8`} type="number" min="0" max="100" step="any" required
              value={threshold} onChange={(event) => setThreshold(event.target.value)} />
          </span>
        </label>
        <label className="text-sm text-muted">
          Durée (s)
          <input className={INPUT} type="number" min="1" max={2147483647} step="1" required
            value={duration} onChange={(event) => setDuration(event.target.value)} />
        </label>
        <label className="col-span-2 text-sm text-muted">
          Sévérité
          <select className={INPUT} value={severity}
            onChange={(event) => setSeverity(event.target.value as AlertRule["severity"])}>
            {Object.entries(SEVERITIES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
      </fieldset>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button type="submit" disabled={!dirty || busy}
          className="rounded-md bg-primary-strong px-4 py-2 text-sm font-semibold text-bg disabled:opacity-50">
          {state?.status === "saving" ? "Enregistrement…" : "Enregistrer"}
        </button>
        {state?.status === "saved" && !dirty && <span role="status" className="text-sm text-success">Règle enregistrée.</span>}
      </div>
      {state?.status === "error" && <p role="alert" className="mt-3 text-sm text-danger">{state.message}</p>}
    </form>
  );
}

export function SettingsView() {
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
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="flex items-center gap-2.5 text-2xl font-semibold sm:text-3xl">
          <span className="grid size-8 shrink-0 place-items-center rounded-md bg-primary/10 text-primary">
            <Settings2 size={18} aria-hidden="true" />
          </span>
          Settings
        </h1>
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-2 text-sm text-muted">
            <span className={`h-2 w-2 rounded-full ${apiOnline === null ? "bg-muted" : apiOnline ? "bg-success" : "bg-danger"}`} />
            {apiOnline === null ? "Vérification de l’API…" : apiOnline ? "API disponible" : "API indisponible"}
          </span>
          <button type="button" onClick={reload} disabled={loading || saveState?.status === "saving"}
            className="inline-flex items-center gap-2 rounded-md border border-border bg-surface px-3 py-2 text-sm hover:border-primary disabled:opacity-50">
            <RefreshCw size={15} /> Actualiser
          </button>
        </div>
      </div>
      <section aria-labelledby="account-title" className="mt-6 space-y-3 rounded-lg border border-border bg-surface p-4">
        <h2 id="account-title" className="flex items-center gap-2 text-lg font-semibold">
          <UserRound size={17} className="text-primary" aria-hidden="true" />
          Mon compte
        </h2>
        <OAuthActions mode="link" />
        <AccountDeletion />
      </section>
      <WorkspaceMembers />
      <section className="mt-8">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <BellRing size={17} className="text-primary" aria-hidden="true" />
          Règles d’alerte fixes
        </h2>
        <p className="mt-1 text-sm text-muted">Les règles enregistrées s’appliquent au prochain cycle de détection, toutes les 10 secondes.</p>
        {error && <p role="alert" className="mt-4 text-sm text-danger">{error}</p>}
        {!rules && !error && <p className="mt-4 text-sm text-muted">Chargement des règles…</p>}
        {rules?.length === 0 && <p className="mt-4 text-sm text-muted">Aucune règle active.</p>}
        <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rules?.map((rule) => (
            <RuleEditor key={`${rule.id}-${rule.revision}`} rule={rule} saveState={saveState}
              busy={loading || saveState?.status === "saving"} onSave={save} />
          ))}
        </div>
      </section>
      <aside className="mt-6 flex items-start gap-3 rounded-lg border border-border bg-surface/60 p-4 text-sm text-muted">
        <CircleHelp size={17} className="mt-0.5 shrink-0 text-primary" />
        <p>Les paramètres EWMA et Isolation Forest se règlent dans le service Python.{" "}
          <Link href="/methods" className="font-medium text-primary hover:underline">Voir les méthodes de détection</Link>.
        </p>
      </aside>
    </>
  );
}
