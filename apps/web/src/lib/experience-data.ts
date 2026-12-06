import type { Locale } from "./landing-copy";

export type Phase = "baseline" | "drift" | "alert" | "triage";
export type SceneView = "city" | "graph";
export type ServerStatus = "healthy" | "warning" | "critical";
export type RoleKey = "edge" | "api" | "database" | "cache" | "worker" | "queue" | "replica";
export type CityName = Record<Locale, string>;

export type DemoServer = {
  id: string;
  name: string;
  city: CityName;
  role: RoleKey;
  /** Angle sur l'anneau de la ville, en radians. */
  angle: number;
  baseCpu: number;
  baseRam: number;
  baseDisk: number;
  baseLatency: number;
  seed: number;
};

export const SCENARIO_SERVER_ID = "api-fra-02";
export const CITY_RADIUS = 4.1;

export const PHASE_ORDER: Phase[] = ["baseline", "drift", "alert", "triage"];

export const DURATIONS: Record<Phase, number> = {
  baseline: 4200,
  drift: 5200,
  alert: 7200,
  triage: 5200,
};

// Les huit serveurs sont des données de démonstration : aucun n'est réellement
// supervisé par cette page. La topologie et les métriques sont déterministes.
export const DEMO_SERVERS: DemoServer[] = [
  {
    id: "api-fra-02",
    name: "api-fra-02",
    city: { fr: "Francfort", en: "Frankfurt" },
    role: "api",
    angle: 0.55,
    baseCpu: 46,
    baseRam: 58,
    baseDisk: 41,
    baseLatency: 24,
    seed: 1.2,
  },
  {
    id: "db-nyc-01",
    name: "db-nyc-01",
    city: { fr: "New York", en: "New York" },
    role: "database",
    angle: 1.335,
    baseCpu: 61,
    baseRam: 72,
    baseDisk: 58,
    baseLatency: 38,
    seed: 2.1,
  },
  {
    id: "cache-sao-01",
    name: "cache-sao-01",
    city: { fr: "São Paulo", en: "São Paulo" },
    role: "cache",
    angle: 2.12,
    baseCpu: 37,
    baseRam: 64,
    baseDisk: 31,
    baseLatency: 44,
    seed: 3.4,
  },
  {
    id: "queue-syd-01",
    name: "queue-syd-01",
    city: { fr: "Sydney", en: "Sydney" },
    role: "queue",
    angle: 2.905,
    baseCpu: 33,
    baseRam: 48,
    baseDisk: 29,
    baseLatency: 52,
    seed: 4.2,
  },
  {
    id: "worker-sin-01",
    name: "worker-sin-01",
    city: { fr: "Singapour", en: "Singapore" },
    role: "worker",
    angle: 3.69,
    baseCpu: 57,
    baseRam: 61,
    baseDisk: 36,
    baseLatency: 47,
    seed: 5.3,
  },
  {
    id: "db-tok-02",
    name: "db-tok-02",
    city: { fr: "Tokyo", en: "Tokyo" },
    role: "replica",
    angle: 4.475,
    baseCpu: 49,
    baseRam: 66,
    baseDisk: 55,
    baseLatency: 41,
    seed: 6.1,
  },
  {
    id: "api-mum-01",
    name: "api-mum-01",
    city: { fr: "Mumbai", en: "Mumbai" },
    role: "api",
    angle: 5.26,
    baseCpu: 43,
    baseRam: 54,
    baseDisk: 38,
    baseLatency: 36,
    seed: 7.2,
  },
  {
    id: "edge-par-01",
    name: "edge-par-01",
    city: { fr: "Paris", en: "Paris" },
    role: "edge",
    angle: 6.045,
    baseCpu: 35,
    baseRam: 46,
    baseDisk: 33,
    baseLatency: 18,
    seed: 8.4,
  },
];

const SCENARIO_CPU: Record<Phase, number> = {
  baseline: 44,
  drift: 72,
  alert: 94,
  triage: 78,
};

const SCENARIO_RAM: Record<Phase, number> = {
  baseline: 58,
  drift: 68,
  alert: 78,
  triage: 72,
};

const SCENARIO_LATENCY: Record<Phase, number> = {
  baseline: 24,
  drift: 46,
  alert: 172,
  triage: 82,
};

const SCENARIO_EWMA: Record<Phase, number> = {
  baseline: 2.6,
  drift: 5.9,
  alert: 9.7,
  triage: 4.1,
};

export type DemoMetrics = {
  cpu: number;
  ram: number;
  disk: number;
  latency: number;
  ewma: number;
};

export function serverById(id: string): DemoServer | undefined {
  return DEMO_SERVERS.find((server) => server.id === id);
}

export function nextPhase(phase: Phase): Phase {
  return PHASE_ORDER[(PHASE_ORDER.indexOf(phase) + 1) % PHASE_ORDER.length];
}

export function scenePosition(server: DemoServer): [number, number] {
  return [
    Math.cos(server.angle) * CITY_RADIUS,
    Math.sin(server.angle) * CITY_RADIUS,
  ];
}

export function statusFor(server: DemoServer, phase: Phase): ServerStatus {
  if (server.id === SCENARIO_SERVER_ID) {
    if (phase === "alert") return "critical";
    if (phase === "drift" || phase === "triage") return "warning";
    return "healthy";
  }
  // La base primaire encaisse le trafic de l'API dégradée.
  if (server.id === "db-nyc-01" && (phase === "alert" || phase === "triage")) {
    return "warning";
  }
  return "healthy";
}

export function metricFor(server: DemoServer, phase: Phase): DemoMetrics {
  const scenario = server.id === SCENARIO_SERVER_ID;
  const cascading = server.id === "db-nyc-01" && (phase === "alert" || phase === "triage");

  if (scenario) {
    return {
      cpu: SCENARIO_CPU[phase],
      ram: SCENARIO_RAM[phase],
      disk: server.baseDisk + (phase === "alert" ? 3 : phase === "drift" ? 1 : 0),
      latency: SCENARIO_LATENCY[phase],
      ewma: SCENARIO_EWMA[phase],
    };
  }

  if (cascading) {
    return {
      cpu: 76,
      ram: 82,
      disk: server.baseDisk,
      latency: 74,
      ewma: 2.3,
    };
  }

  return {
    cpu: server.baseCpu,
    ram: server.baseRam,
    disk: server.baseDisk,
    latency: server.baseLatency,
    ewma: 1.1 + (server.seed % 1) * 0.4,
  };
}

export function towerHeight(cpu: number): number {
  return 1.45 + (Math.min(100, Math.max(0, cpu)) / 100) * 2.5;
}

export function buildCpuSeries(
  server: DemoServer,
  phase: Phase,
  tick: number,
  points = 24,
): number[] {
  const target = metricFor(server, phase).cpu;
  return Array.from({ length: points }, (_, index) => {
    const progress = index / (points - 1);
    const eased = progress * progress * (3 - 2 * progress);
    const ramp = Math.min(1, Math.max(0, (eased - 0.3) / 0.7));
    const noise =
      Math.sin((tick + index) * 0.62 + server.seed * 1.7) * 1.6 +
      Math.sin((tick + index) * 0.21 + server.seed) * 0.7;
    return Math.min(100, Math.max(0, server.baseCpu + (target - server.baseCpu) * ramp + noise));
  });
}
