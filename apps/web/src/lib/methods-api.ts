import { fetchDashboard } from "./api";

export type DetectionMethodKey = "static" | "ewma" | "iforest" | "heartbeat";

export type MethodEvaluation = {
  eligible_experiments: number;
  detections_in_windows: number;
  detected_experiments: number;
  recall: number | null;
  event_precision: number | null;
  false_alerts_per_day: number | null;
  mean_detection_delay_s: number | null;
};

export type ScenarioEvaluation = {
  scenario: string;
  experiment_count: number;
  methods: Record<DetectionMethodKey, number | null>;
};

export type MethodsSummary = {
  experiment_count: number;
  period: { from: string; to: string; days: number } | null;
  methods: Record<DetectionMethodKey, MethodEvaluation>;
  scenarios: ScenarioEvaluation[];
};

export async function fetchMethodsSummary(signal?: AbortSignal): Promise<MethodsSummary> {
  const response = await fetchDashboard("/api/v1/evaluations/summary", signal);
  if (!response.ok) throw new Error(`API ${response.status}`);
  return response.json();
}

export type ActiveTrial = { id: string; server_id: string; server_name: string; scenario: string; injected_at: string };

export async function fetchActiveTrials(signal?: AbortSignal): Promise<ActiveTrial[]> {
  const response = await fetchDashboard("/api/v1/experiments/active", signal);
  if (!response.ok) throw new Error(`Chargement des essais impossible (HTTP ${response.status}).`);
  return response.json();
}

export async function startTrial(server_id: string, scenario: string) {
  const response = await fetchDashboard("/api/v1/experiments", undefined, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ server_id, scenario }),
  });
  if (response.status === 409) throw new Error("Un essai est déjà en cours sur ce serveur.");
  if (response.status === 404) throw new Error("Ce serveur est indisponible.");
  if (!response.ok) throw new Error(`Démarrage impossible (HTTP ${response.status}).`);
}

export async function endTrial(id: string) {
  const response = await fetchDashboard(`/api/v1/experiments/${encodeURIComponent(id)}/end`, undefined, { method: "POST" });
  if (!response.ok) throw new Error(`Clôture impossible (HTTP ${response.status}).`);
}
