"use client";

import { BellOff, Check, Mail, ShieldAlert, Activity } from "lucide-react";
import { useEffect, useState } from "react";
import { fetchDashboard } from "@/lib/api";

const path = "/api/v1/settings/notifications";
const choices = [
  { mode: "off", label: "Désactivées", icon: BellOff },
  { mode: "critical", label: "Critiques uniquement", icon: ShieldAlert },
  { mode: "all", label: "Tous les incidents", icon: Activity },
] as const;

type Preferences = { mode: typeof choices[number]["mode"]; recovery: boolean; email: string };

export function NotificationPreferences() {
  const [saved, setSaved] = useState<Preferences>();
  const [draft, setDraft] = useState<Preferences>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetchDashboard(path, controller.signal);
        if (!response.ok) throw new Error();
        const result: Preferences = await response.json();
        if (!controller.signal.aborted) {
          setSaved(result);
          setDraft(result);
        }
      } catch {
        if (!controller.signal.aborted) setError(true);
      }
    }
    void load();
    return () => controller.abort();
  }, [revision]);

  function edit(next: Preferences) {
    setConfirmed(false);
    setError(false);
    setDraft(next);
  }

  async function save() {
    if (!draft || busy) return;
    setBusy(true);
    setError(false);
    try {
      const response = await fetchDashboard(path, undefined, {
        method: "PUT", headers: { "content-type": "application/json" },
        body: JSON.stringify({ mode: draft.mode, recovery: draft.recovery }),
      });
      if (!response.ok) throw new Error();
      const result: Preferences = await response.json();
      setSaved(result);
      setDraft(result);
      setConfirmed(true);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="notifications" className="rounded-xl border border-border bg-surface/50 text-sm">
      <div className="border-b border-border px-5 py-4">
        <h2 className="flex items-center gap-2 font-semibold"><Mail size={16} className="text-primary" aria-hidden />Notifications par e-mail</h2>
        <p className="mt-1 text-xs text-muted">Ce choix concerne uniquement votre compte dans cet espace.</p>
      </div>
      <div className="space-y-4 px-5 py-4">
        {draft ? <>
          <fieldset disabled={busy} className="min-w-0">
            <legend className="mb-3 text-xs text-muted">Adresse vérifiée · <strong className="text-text wrap-anywhere">{draft.email}</strong></legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {choices.map(({ mode, label, icon: Icon }) => (
                <label key={mode} className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium focus-within:ring-2 focus-within:ring-primary ${draft.mode === mode ? "border-primary bg-primary/10 text-primary" : "border-border text-muted hover:bg-white/5"}`}>
                  <input className="sr-only" type="radio" name="notifications" checked={draft.mode === mode} onChange={() => edit({ ...draft, mode })} />
                  <Icon size={15} aria-hidden />{label}
                  {draft.mode === mode && <Check className="ml-auto" size={14} aria-hidden />}
                </label>
              ))}
            </div>
            {draft.mode !== "off" && <>
              <p className="mt-3 text-xs leading-relaxed text-muted">
                {draft.mode === "critical" ? "Serveurs hors ligne et règles de niveau critique." : "Seuils CPU, RAM et disque, serveurs hors ligne, EWMA et Isolation Forest."}
                {" "}Une seule alerte par serveur, méthode, métrique et niveau sur 15 minutes.
              </p>
              <label className="mt-4 flex items-center gap-2 text-xs">
                <input type="checkbox" className="size-4 accent-primary" checked={draft.recovery} onChange={e => edit({ ...draft, recovery: e.target.checked })} />
                Me prévenir aussi à la résolution de l’incident
              </label>
            </>}
          </fieldset>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={save} disabled={busy || (saved?.mode === draft.mode && (draft.mode === "off" || saved.recovery === draft.recovery))}
              className="min-h-9 rounded-md bg-primary px-4 text-xs font-semibold text-bg hover:brightness-110 disabled:opacity-45">
              {busy ? "Enregistrement…" : "Enregistrer"}
            </button>
            {confirmed && <span role="status" className="text-xs text-emerald-300">Préférences enregistrées.</span>}
            {error && <span role="alert" className="text-xs text-danger">Échec de l’enregistrement. Réessayez.</span>}
          </div>
        </> : error ? <button className="text-primary" onClick={() => { setError(false); setRevision(n => n + 1); }}>Chargement impossible. Réessayer</button>
          : <p role="status" className="text-xs text-muted">Chargement des préférences…</p>}
      </div>
    </section>
  );
}
