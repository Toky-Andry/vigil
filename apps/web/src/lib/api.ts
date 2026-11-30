export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export async function fetchDashboard(
  path: string, signal?: AbortSignal, init?: Pick<RequestInit, "method" | "headers" | "body">,
): Promise<Response> {
  const response = await fetch(`${API_URL}${path}`, { ...init, signal, cache: "no-store", credentials: "include" });
  if (response.status === 401 && !signal?.aborted) window.location.replace("/login");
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

export type ServerSummary = {
  id: string;
  name: string;
  ip: string | null;
  os: string | null;
  status: "online" | "offline";
  last_seen_at: string | null;
  latest: Latest | null;
};

export async function fetchServers(signal?: AbortSignal): Promise<ServerSummary[]> {
  const res = await fetchDashboard("/api/v1/servers", signal);
  if (!res.ok) throw new Error(`API ${res.status}`);
  return res.json();
}

export type RangeKey = "1h" | "6h" | "24h" | "7d";

export type MetricPoint = {
  ts: string;
  cpu_pct: number | null;
  ram_pct: number | null;
  disk_pct: number | null;
  load1: number | null;
  net_rx_bps: number | null;
  net_tx_bps: number | null;
};

export type MetricsResponse = {
  server: { id: string; name: string };
  range: RangeKey;
  bucket_s: number;
  points: MetricPoint[];
};

export async function fetchMetrics(
  id: string,
  range: RangeKey,
  signal?: AbortSignal,
): Promise<MetricsResponse> {
  const res = await fetchDashboard(`/api/v1/servers/${id}/metrics?range=${range}`, signal);
  if (!res.ok) throw new Error(`API ${res.status}`);
  return res.json();
}
