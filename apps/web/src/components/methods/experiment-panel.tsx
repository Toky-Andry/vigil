"use client";

import { useState } from "react";
import type { ServerSummary } from "@/lib/api";
import { endTrial, startTrial, type ActiveTrial } from "@/lib/methods-api";

export const scenarioLabels: Record<string, string> = {
  cpu: "Surcharge CPU", memory: "Pression mémoire", disk: "Remplissage disque",
  agent_offline: "Agent interrompu", other: "Autre scénario",
};

export function ExperimentPanel({ servers, active, reload }: {
  servers: ServerSummary[];
  active: ActiveTrial[];
  reload: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const available = servers.filter((server) => !active.some((trial) => trial.server_id === server.id));
  async function submit(operation: () => Promise<void>, success: string) {
    setBusy(true);
    setMessage("");
    try {
      await operation();
      setMessage(success);
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "La demande a échoué.");
    } finally {
      setBusy(false);
      reload();
    }
  }
  const field = "mt-1 block w-full rounded-md border border-border bg-bg px-3 py-2 text-sm";
  return (
    <section className="mt-6 rounded-lg border border-border bg-surface p-5">
      <h2 className="font-semibold">Enregistrer une expérience</h2>
      <p className="mt-1 text-sm text-muted">Démarrez le chronomètre juste avant de provoquer la charge ou d’arrêter l’agent sur le serveur choisi. Terminez l’essai à la fin de l’injection.</p>
      {available.length > 0 ? (
        <form className="mt-4 flex flex-wrap items-end gap-3" onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          void submit(() => startTrial(String(data.get("server")), String(data.get("scenario"))), "Essai démarré.");
        }}>
          <label className="text-sm">Serveur
            <select name="server" required className={field}>
              {available.map((server) => <option key={server.id} value={server.id}>{server.name} · {server.status === "online" ? "en ligne" : "hors ligne"}</option>)}
            </select>
          </label>
          <label className="text-sm">Scénario
            <select name="scenario" className={field}>
              {Object.entries(scenarioLabels).filter(([key]) => key !== "other").map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
          <button type="submit" disabled={busy} className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-bg disabled:opacity-50">Démarrer l’essai</button>
        </form>
      ) : <p className="mt-3 text-sm text-muted">{servers.length ? "Chaque serveur disponible a un essai en cours." : "Ajoutez un serveur depuis la page Servers pour démarrer un essai."}</p>}
      {active.map((trial) => (
        <div key={trial.id} className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-sm">
          <p><strong>{trial.server_name}</strong> · {scenarioLabels[trial.scenario] ?? trial.scenario} · Depuis le {new Date(trial.injected_at).toLocaleString("fr-FR")}</p>
          <button type="button" disabled={busy} className="rounded-md border border-border px-3 py-2 disabled:opacity-50"
            onClick={() => void submit(() => endTrial(trial.id), "Essai terminé.")}>Terminer l’essai</button>
        </div>
      ))}
      <p role="status" className="mt-2 text-sm">{message}</p>
    </section>
  );
}
