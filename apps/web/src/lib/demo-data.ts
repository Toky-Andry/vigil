import type { MetricPoint } from "./api";

export const servers = [
  { name: "api-paris-01", metric: "cpu_pct", label: ["CPU", "CPU"], threshold: 85, minutes: 5 },
  { name: "db-london-02", metric: "ram_pct", label: ["Mémoire", "Memory"], threshold: 90, minutes: 5 },
  { name: "files-berlin-03", metric: "disk_pct", label: ["Disque", "Disk"], threshold: 90, minutes: 10 },
] as const;

const start = Date.UTC(2026, 10, 30, 9);

// Une mesure toutes les dix secondes. Les deux dernières phases durent
// une minute de plus que la fenêtre de détection du serveur.
export const simulations = servers.map(({ metric, minutes }, id) => {
  const duration = (minutes + 1) * 6;
  const ends = [36, 36 + duration, 36 + 2 * duration];
  const points: MetricPoint[] = Array.from({ length: ends[2] + 1 }, (_, index) => {
    const busy = index > ends[0] && index <= ends[1];
    const t = index + 4 * id;
    const high = busy && metric === "cpu_pct";
    return {
      ts: new Date(start + index * 10_000).toISOString(),
      cpu_pct: (high ? 94 : 32 + 6 * id) + 3 * Math.sin(t * 0.7) + 2 * Math.cos(t * 1.9),
      ram_pct: (busy && metric === "ram_pct" ? 96 : 53 + id * 7) + 1.5 * Math.cos(t * 0.18),
      disk_pct: (busy && metric === "disk_pct" ? 94 : 38 + id * 15) + index * 0.012,
      load1: null,
      net_rx_bps: Math.round((high ? 18 : 6 + id) * 1e6 + 9e5 * Math.sin(t)),
      net_tx_bps: Math.round((high ? 9 : 3 + id) * 1e6 + 6e5 * Math.cos(t * 0.8)),
    };
  });
  return ends.map(end => points.slice(0, end + 1));
});
