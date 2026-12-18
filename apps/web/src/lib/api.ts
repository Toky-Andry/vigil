import { openWorkspace, selectedWorkspace } from "./workspace-selection";
import type { Incident } from "./incidents-api";

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export async function fetchDashboard(
  path: string, signal?: AbortSignal, init?: Pick<RequestInit, "method" | "headers" | "body">,
): Promise<Response> {
  const headers = new Headers(init?.headers);
  const workspace = selectedWorkspace();
  if (workspace) headers.set("x-vigil-workspace", workspace);
  const response = await fetch(`${API_URL}${path}`, { ...init, headers, signal, cache: "no-store", credentials: "include" });
  if (response.status === 401 && !signal?.aborted) window.location.replace("/login");
  if (response.status === 403 && workspace && !signal?.aborted) {
    const body = await response.clone().json();
    if (body.error === "workspace_unavailable" && selectedWorkspace() === workspace) openWorkspace(null);
  }
  return response;
}

export type Latest = {
  ts: string;
  cpu_pct: number | null;
  ram_pct: number | null;
  disk_pct: number | null;
  load1: number | null;
  net_rx_bps: number | null;
  net_tx_bps: number | null;
};

type ServerInfo = {
  id: string;
  name: string;
  ip: string | null;
  os: string | null;
  status: "online" | "offline" | "revoked";
  revoked_at: string | null;
  last_seen_at: string | null;
};

export type ServerSummary = ServerInfo & {
  cpu_history?: (number | null)[];
  latest: Latest | null;
  open_incidents: number;
  priority_incident: Pick<Incident, "id" | "severity" | "message"> | null;
};

export async function fetchServers(signal?: AbortSignal, includeRevoked = false): Promise<ServerSummary[]> {
  const path = includeRevoked ? "/api/v1/servers?include_revoked=true" : "/api/v1/servers";
  const res = await fetchDashboard(path, signal);
  if (!res.ok) throw new Error(`API ${res.status}`);
  return res.json();
}

export type CreatedServer = { id: string; name: string; api_key: string };

export async function createServer(
  server: { name: string; ip: string | null; os: string | null }, signal: AbortSignal,
): Promise<CreatedServer> {
  const res = await fetchDashboard("/api/v1/servers", signal, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(server),
  });
  if (res.status === 409) throw new Error("Un serveur porte déjà ce nom.");
  if (res.status === 400) throw new Error("Vérifiez le nom et l’adresse IPv4 ou IPv6 du serveur.");
  if (!res.ok) throw new Error(`Création impossible (HTTP ${res.status}).`);
  return res.json();
}

export async function revokeAgent(id: string): Promise<void> {
  const res = await fetchDashboard(`/api/v1/servers/${encodeURIComponent(id)}/revoke`, undefined, { method: "POST" });
  if (!res.ok) throw new Error(`Révocation impossible (HTTP ${res.status}).`);
}

export async function deleteServer(id: string): Promise<void> {
  const res = await fetchDashboard(`/api/v1/servers/${encodeURIComponent(id)}`, undefined, { method: "DELETE" });
  if (!res.ok && res.status !== 404) throw new Error(`Suppression impossible (HTTP ${res.status}).`);
}

export type RangeKey = "1h" | "6h" | "24h" | "7d";

export type MetricPoint = {
  ts: string;
  interval_s?: number;
  cpu_pct: number | null;
  ram_pct: number | null;
  disk_pct: number | null;
  load1: number | null;
  net_rx_bps: number | null;
  net_tx_bps: number | null;
};

export type MetricsResponse = {
  server: ServerInfo;
  range: RangeKey;
  bucket_s: number;
  points: MetricPoint[];
};

export async function fetchMetrics(
  id: string,
  range: RangeKey,
  signal?: AbortSignal,
): Promise<MetricsResponse | "not_found"> {
  const res = await fetchDashboard(`/api/v1/servers/${id}/metrics?range=${range}`, signal);
  if (res.status === 404) return "not_found";
  if (!res.ok) throw new Error(`API ${res.status}`);
  return res.json();
}
