"use client";

import { useState } from "react";
import { CircleCheck, FlaskConical, Play, Square, Timer, TriangleAlert } from "lucide-react";
import type { ServerSummary } from "@/lib/api";
import { endTrial, startTrial, type ActiveTrial } from "@/lib/methods-api";

export const scenarioLabels: Record<string, string> = {
  cpu: "Surcharge CPU",
  memory: "Pression mémoire",
  disk: "Remplissage disque",
  agent_offline: "Agent interrompu",
  other: "Autre scénario",
};

const LABEL = "text-[10px] tracking-[0.1em] text-muted uppercase";
const FIELD = "mt-1 block w-full rounded-md border border-border bg-bg px-3 py-2 text-sm text-text";

export function ExperimentPanel({
  servers,
  active,
  reload,
}: {
  servers: ServerSummary[];
  active: ActiveTrial[];
  reload: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [tone, setTone] = useState<"idle" | "ok" | "error">("idle");
  const available = servers.filter((server) => !active.some((trial) => trial.server_id === server.id));

  async function submit(operation: () => Promise<void>, success: string) {
    setBusy(true);
    setMessage("");
    try {
      await operation();
      setTone("ok");
      setMessage(success);
    } catch (cause) {
      setTone("error");
      setMessage(cause instanceof Error ? cause.message : "La demande a échoué.");
    } finally {
      setBusy(false);
      reload();
    }
  }

  return (
    <section className="mt-6 rounded-lg border border-border bg-surface p-5">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-md bg-bg text-primary">
          <FlaskConical size={17} aria-hidden="true" />
        </span>
        <div>
          <h2 className="font-semibold">Enregistrer une expérience</h2>
          <p className="mt-1 max-w-3xl text-sm leading-6 text-muted">
            Démarrez le chronomètre juste avant de provoquer la charge ou d’arrêter l’agent sur le serveur choisi.
            Terminez l’essai à la fin de l’injection.
          </p>
        </div>
      </div>

      {available.length > 0 ? (
        <form
          className="mt-4 grid gap-3 rounded-md border border-border/70 bg-bg/60 p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end"
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            void submit(
              () => startTrial(String(data.get("server")), String(data.get("scenario"))),
              "Essai démarré.",
            );
          }}
        >
          <label className={LABEL}>
            Serveur
            <select name="server" required className={FIELD}>
              {available.map((server) => (
                <option key={server.id} value={server.id}>
                  {server.name} · {server.status === "online" ? "en ligne" : "hors ligne"}
                </option>
              ))}
            </select>
          </label>
          <label className={LABEL}>
            Scénario
            <select name="scenario" className={FIELD}>
              {Object.entries(scenarioLabels)
                .filter(([key]) => key !== "other")
                .map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
            </select>
          </label>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex h-[38px] items-center justify-center gap-2 rounded-md bg-primary-strong px-4 text-sm font-semibold text-bg transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            <Play size={14} aria-hidden="true" /> Démarrer l’essai
          </button>
        </form>
      ) : (
        <p className="mt-3 rounded-md border border-border/70 bg-bg/60 p-3 text-sm text-muted">
          {servers.length
            ? "Chaque serveur disponible a un essai en cours."
            : "Ajoutez un serveur depuis la page Servers pour démarrer un essai."}
        </p>
      )}

      <div className="mt-3 space-y-3">
        {active.map((trial) => (
          <div
            key={trial.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-primary/30 bg-primary/5 p-3"
          >
            <div className="flex items-center gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-md bg-bg text-primary">
                <Timer size={16} aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-medium">{trial.server_name}</p>
                <p className="mt-0.5 font-mono text-[10px] tracking-[0.08em] text-muted uppercase">
                  {scenarioLabels[trial.scenario] ?? trial.scenario} · depuis{" "}
                  {new Date(trial.injected_at).toLocaleString("fr-FR")}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-1.5 text-xs transition-colors hover:border-primary disabled:opacity-50"
              onClick={() => void submit(() => endTrial(trial.id), "Essai terminé.")}
            >
              <Square size={12} aria-hidden="true" /> Terminer l’essai
            </button>
          </div>
        ))}
      </div>

      {message && (
        <p
          role="status"
          className={`mt-3 inline-flex items-center gap-1.5 text-sm ${tone === "error" ? "text-danger" : "text-success"}`}
        >
          {tone === "error" ? (
            <TriangleAlert size={14} aria-hidden="true" />
          ) : (
            <CircleCheck size={14} aria-hidden="true" />
          )}
          {message}
        </p>
      )}
    </section>
  );
}
