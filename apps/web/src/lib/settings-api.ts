import { API_URL, fetchDashboard } from "./api";

export type AlertRule = {
  id: string;
  name: string;
  metric: string;
  operator: ">" | "<";
  threshold: number;
  duration_s: number;
  severity: "info" | "warning" | "critical";
  revision: string;
};

export async function fetchAlertRules(signal?: AbortSignal): Promise<AlertRule[]> {
  const response = await fetchDashboard("/api/v1/settings/alert-rules", signal);
  if (!response.ok) throw new Error(`API ${response.status}`);
  return response.json();
}

export async function saveAlertRule(
  id: string,
  edit: Pick<AlertRule, "threshold" | "duration_s" | "severity" | "revision">,
): Promise<AlertRule> {
  const response = await fetchDashboard(`/api/v1/settings/alert-rules/${encodeURIComponent(id)}`, undefined, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(edit),
  });
  if (response.status === 409) throw new Error("Cette règle a changé. Actualisez les règles avant de réessayer.");
  if (response.status === 400) throw new Error("Vérifiez le seuil, la durée et la sévérité.");
  if (!response.ok) throw new Error(`Enregistrement impossible (HTTP ${response.status}).`);
  return response.json();
}

export async function fetchApiHealth(signal?: AbortSignal): Promise<boolean> {
  const response = await fetch(`${API_URL}/health`, { signal, cache: "no-store", credentials: "include" });
  if (!response.ok) throw new Error(`API ${response.status}`);
  const health: { status?: string } = await response.json();
  return health.status === "ok";
}
