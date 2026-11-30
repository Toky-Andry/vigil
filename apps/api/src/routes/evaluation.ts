import type { FastifyInstance } from "fastify";
import { pool } from "../db.js";

const METHODS = ["static", "ewma", "iforest", "heartbeat"] as const;
type Method = (typeof METHODS)[number];
const scenarioMetrics = new Map([["cpu", "cpu_pct"], ["memory", "ram_pct"], ["disk", "disk_pct"]]);
type Trial = { id: string; server_id: string; scenario: string; injected_at: Date; ended_at: Date };
type Incident = { server_id: string; method: Method; metric: string | null; detected_at: Date };

function eligible(method: Method, scenario: string) {
  return method === "heartbeat" ? scenario === "agent_offline" : scenarioMetrics.has(scenario);
}

function matchesMetric(incident: Incident, scenario: string) {
  if (incident.method === "heartbeat") return incident.metric === null;
  if (incident.method === "iforest") return incident.metric === "system";
  return incident.metric === scenarioMetrics.get(scenario);
}

export function summarizeExperiments(trials: Trial[], incidents: Incident[]) {
  const scenarios = [...new Set(trials.map((trial) => trial.scenario))].map((scenario) => ({
    scenario,
    experiment_count: trials.filter((trial) => trial.scenario === scenario).length,
    methods: {} as Record<Method, number | null>,
  }));
  const methods = Object.fromEntries(METHODS.map((method) => {
    const candidates = trials.filter((trial) => eligible(method, trial.scenario))
      .sort((a, b) => +b.injected_at - +a.injected_at || a.id.localeCompare(b.id));
    const servers = new Map<string, { start: number; end: number; trials: Trial[] }>();
    for (const trial of candidates) {
      const server = servers.get(trial.server_id) ?? { start: Infinity, end: -Infinity, trials: [] };
      server.start = Math.min(server.start, +trial.injected_at);
      server.end = Math.max(server.end, +trial.ended_at);
      server.trials.push(trial);
      servers.set(trial.server_id, server);
    }
    const delays = new Map<string, number>();
    let events = 0;
    let matched = 0;
    for (const incident of incidents) {
      if (incident.method !== method) continue;
      const server = servers.get(incident.server_id);
      const at = +incident.detected_at;
      if (!server || at < server.start || at > server.end) continue;
      events++;
      const trial = server.trials.find((item) =>
        +item.injected_at <= at && at <= +item.ended_at && matchesMetric(incident, item.scenario));
      if (!trial) continue;
      matched++;
      const delay = (at - +trial.injected_at) / 1000;
      delays.set(trial.id, Math.min(delays.get(trial.id) ?? Infinity, delay));
    }
    for (const row of scenarios) {
      row.methods[method] = eligible(method, row.scenario)
        ? candidates.filter((trial) => trial.scenario === row.scenario && delays.has(trial.id)).length : null;
    }
    const days = [...servers.values()].reduce((sum, server) => sum + (server.end - server.start) / 86_400_000, 0);
    return [method, {
      eligible_experiments: candidates.length,
      detected_experiments: delays.size,
      detections_in_windows: matched,
      all_incidents_in_period: events,
      observed_days: days,
      recall: candidates.length ? delays.size / candidates.length : null,
      event_precision: events ? matched / events : null,
      false_alerts_per_day: days ? (events - matched) / days : null,
      mean_detection_delay_s: delays.size ? [...delays.values()].reduce((sum, delay) => sum + delay, 0) / delays.size : null,
    }];
  }));
  const start = trials.reduce((min, trial) => Math.min(min, +trial.injected_at), Infinity);
  const end = trials.reduce((max, trial) => Math.max(max, +trial.ended_at), -Infinity);
  return {
    experiment_count: trials.length,
    period: trials.length ? { from: new Date(start), to: new Date(end), days: (end - start) / 86_400_000 } : null,
    methods, scenarios,
  };
}

export async function evaluationSummary(workspace: string | null) {
  const trials = await pool.query<Trial>(
    `SELECT id, server_id, scenario, injected_at, ended_at FROM experiments WHERE ended_at IS NOT NULL
     AND ($2::boolean OR server_id IN (SELECT id FROM servers WHERE workspace_id=$1)) ORDER BY injected_at, id`,
    [workspace, workspace === null],
  );
  if (!trials.rowCount) return summarizeExperiments([], []);
  const incidents = await pool.query<Incident>(
    `SELECT i.server_id, i.method, i.metric, i.detected_at FROM incidents i
     JOIN (SELECT server_id, min(injected_at) AS first_start, max(ended_at) AS last_end
           FROM experiments WHERE id = ANY($1::uuid[]) GROUP BY server_id) p USING (server_id)
     WHERE i.detected_at BETWEEN p.first_start AND p.last_end AND i.method = ANY($2::text[])`,
    [trials.rows.map((trial) => trial.id), METHODS],
  );
  return summarizeExperiments(trials.rows, incidents.rows);
}

export async function evaluationRoutes(app: FastifyInstance, options: { internal?: boolean }) {
  app.get("/evaluations/summary", async (req) => evaluationSummary(options.internal ? null : req.workspaceId));
}
