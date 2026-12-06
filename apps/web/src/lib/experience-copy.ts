import type { Phase, RoleKey, ServerStatus } from "./experience-data";
import type { Locale } from "./landing-copy";

type Copy = {
  htmlLang: string;
  header: { back: string; dashboard: string; experience: string; language: string };
  intro: { eyebrow: string; title: string; body: string; badge: string };
  view: { label: string; city: string; graph: string };
  scenario: {
    title: string;
    subtitle: string;
    play: string;
    pause: string;
    resume: string;
    replay: string;
    live: string;
    paused: string;
    reduced: string;
    note: string;
  };
  phases: Record<Phase, { label: string; time: string; description: string }>;
  status: Record<ServerStatus, string>;
  roles: Record<RoleKey, string>;
  fleet: { title: string; countLabel: string };
  panel: {
    eyebrow: string;
    cpu: string;
    ram: string;
    disk: string;
    latency: string;
    ewma: string;
    incidentTitle: string;
    incidentBody: string;
    detectedIn: string;
    staticDelay: string;
    steady: string;
    events: string;
    open: string;
  };
  events: { title: string; detail: string }[];
  legend: { healthy: string; warning: string; critical: string; hint: string; global: string };
  footer: { note: string; source: string };
};

const fr: Copy = {
  htmlLang: "fr",
  header: {
    back: "Accueil",
    dashboard: "Tableau de bord",
    experience: "Expérience",
    language: "Langue",
  },
  intro: {
    eyebrow: "Expérience 3D",
    title: "La ville des serveurs.",
    body: "Chaque bâtiment est un serveur, chaque lien est un flux. Une dérive CPU se joue sous vos yeux : la ville s’allume, EWMA la repère, la caméra la suit.",
    badge: "Données synthétiques · scénario contrôlé",
  },
  view: { label: "Vue", city: "Ville", graph: "Graphe" },
  scenario: {
    title: "Scénario · saturation CPU",
    subtitle: "api-fra-02 · Francfort",
    play: "Lancer le scénario",
    pause: "Pause",
    resume: "Reprendre",
    replay: "Rejouer",
    live: "En direct",
    paused: "En pause",
    reduced: "Animations désactivées",
    note: "EWMA repère la dérive avant le seuil fixe.",
  },
  phases: {
    baseline: {
      label: "Référence",
      time: "00:00",
      description: "CPU stable · référence EWMA établie",
    },
    drift: {
      label: "Dérive",
      time: "00:12",
      description: "CPU +28 pts · écart 5,9σ",
    },
    alert: {
      label: "Alerte",
      time: "00:18",
      description: "Seuil EWMA franchi · incident ouvert",
    },
    triage: {
      label: "Triage",
      time: "00:24",
      description: "Incident reconnu · CPU redescend",
    },
  },
  status: {
    healthy: "Sain",
    warning: "Dérive",
    critical: "Alerte",
  },
  roles: {
    edge: "Bordure",
    api: "API",
    database: "Base primaire",
    cache: "Cache",
    worker: "Workers",
    queue: "File",
    replica: "Réplica",
  },
  fleet: { title: "Flotte", countLabel: "serveurs" },
  panel: {
    eyebrow: "Serveur sélectionné",
    cpu: "CPU",
    ram: "RAM",
    disk: "Disque",
    latency: "Latence",
    ewma: "Écart EWMA",
    incidentTitle: "Dérive CPU",
    incidentBody: "Saturation lente détectée avant le seuil fixe.",
    detectedIn: "Détecté en",
    staticDelay: "Seuil fixe",
    steady: "Aucun incident · mesures dans la référence.",
    events: "Journal",
    open: "Ouvrir dans Vigil",
  },
  events: [
    { title: "Référence établie", detail: "Baseline EWMA · 10 s" },
    { title: "Dérive détectée", detail: "CPU +28 pts · écart 5,9σ" },
    { title: "Incident ouvert", detail: "Sévérité critique · api-fra-02" },
    { title: "Triage en cours", detail: "Équipe infra notifiée" },
  ],
  legend: {
    healthy: "Sain",
    warning: "Dérive",
    critical: "Alerte",
    hint: "Glissez pour orbiter · cliquez un bâtiment",
    global: "Vue globale",
  },
  footer: {
    note: "Démo · aucun serveur réel n’est supervisé",
    source: "Protocole EWMA",
  },
};

const en: Copy = {
  htmlLang: "en",
  header: {
    back: "Home",
    dashboard: "Dashboard",
    experience: "Experience",
    language: "Language",
  },
  intro: {
    eyebrow: "3D experience",
    title: "The server city.",
    body: "Every building is a server, every link is a stream. A CPU drift plays out in front of you: the city lights up, EWMA catches it, the camera follows.",
    badge: "Synthetic data · controlled scenario",
  },
  view: { label: "View", city: "City", graph: "Graph" },
  scenario: {
    title: "Scenario · CPU saturation",
    subtitle: "api-fra-02 · Frankfurt",
    play: "Play the scenario",
    pause: "Pause",
    resume: "Resume",
    replay: "Replay",
    live: "Live",
    paused: "Paused",
    reduced: "Motion disabled",
    note: "EWMA catches the drift before the static threshold.",
  },
  phases: {
    baseline: {
      label: "Baseline",
      time: "00:00",
      description: "Steady CPU · EWMA baseline established",
    },
    drift: {
      label: "Drift",
      time: "00:12",
      description: "CPU +28 pts · 5.9σ gap",
    },
    alert: {
      label: "Alert",
      time: "00:18",
      description: "EWMA threshold crossed · incident opened",
    },
    triage: {
      label: "Triage",
      time: "00:24",
      description: "Incident acknowledged · CPU falls back",
    },
  },
  status: {
    healthy: "Healthy",
    warning: "Drifting",
    critical: "Alert",
  },
  roles: {
    edge: "Edge",
    api: "API",
    database: "Primary database",
    cache: "Cache",
    worker: "Workers",
    queue: "Queue",
    replica: "Replica",
  },
  fleet: { title: "Fleet", countLabel: "servers" },
  panel: {
    eyebrow: "Selected server",
    cpu: "CPU",
    ram: "RAM",
    disk: "Disk",
    latency: "Latency",
    ewma: "EWMA gap",
    incidentTitle: "CPU drift",
    incidentBody: "Slow saturation caught before the static threshold.",
    detectedIn: "Detected in",
    staticDelay: "Static threshold",
    steady: "No incident · metrics within baseline.",
    events: "Timeline",
    open: "Open in Vigil",
  },
  events: [
    { title: "Baseline established", detail: "EWMA baseline · 10 s" },
    { title: "Drift detected", detail: "CPU +28 pts · 5.9σ gap" },
    { title: "Incident opened", detail: "Critical severity · api-fra-02" },
    { title: "Triage in progress", detail: "Infra team notified" },
  ],
  legend: {
    healthy: "Healthy",
    warning: "Drifting",
    critical: "Alert",
    hint: "Drag to orbit · click a building",
    global: "Global view",
  },
  footer: {
    note: "Demo · no real server is monitored",
    source: "EWMA protocol",
  },
};

export const experienceCopy: Record<Locale, Copy> = { fr, en };
