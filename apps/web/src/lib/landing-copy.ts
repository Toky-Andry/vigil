export type Locale = "fr" | "en";

type Copy = {
  htmlLang: string;
  nav: { problem: string; demo: string; methods: string; results: string; docs: string; experience: string };
  header: { login: string; dashboard: string; register: string; language: string };
  hero: {
    badge: string;
    title: string;
    accent: string;
    subtitle: string;
    primary: string;
    secondary: string;
    github: string;
    globeLabel: string;
    stats: { value: string; label: string }[];
  };
  problem: {
    eyebrow: string;
    title: string;
    intro: string;
    items: { title: string; body: string }[];
  };
  demo: { eyebrow: string; title: string; intro: string; protocol: string };
  methods: {
    eyebrow: string;
    title: string;
    intro: string;
    items: { name: string; tag: string; body: string; signal: string }[];
  };
  architecture: {
    eyebrow: string;
    title: string;
    intro: string;
    steps: { stage: string; title: string; body: string; detail: string }[];
  };
  results: {
    eyebrow: string;
    title: string;
    note: string;
    columns: string[];
    rows: string[][];
    footnote: string;
    link: string;
  };
  cta: { title: string; body: string; primary: string; secondary: string };
  footer: { tagline: string; docs: string; protocol: string; github: string; credit: string };
};

const fr: Copy = {
  htmlLang: "fr",
  nav: {
    problem: "Problème",
    demo: "Démo",
    methods: "Méthodes",
    results: "Résultats",
    docs: "Docs",
    experience: "Expérience",
  },
  header: {
    login: "Se connecter",
    dashboard: "Tableau de bord",
    register: "Créer un compte",
    language: "Langue",
  },
  hero: {
    badge: "EWMA · Isolation Forest · Heartbeat",
    title: "Voyez la panne",
    accent: "avant qu’elle n’arrive.",
    subtitle:
      "Vigil supervise vos serveurs et détecte les dérives que les seuils fixes laissent passer.",
    primary: "Entrer dans la supervision",
    secondary: "Voir l’expérience",
    github: "GitHub",
    globeLabel: "8 régions · flux live",
    stats: [
      { value: "10 s", label: "entre deux mesures" },
      { value: "3", label: "méthodes de détection" },
      { value: "1", label: "agent par serveur" },
    ],
  },
  problem: {
    eyebrow: "Le problème",
    title: "Un seuil fixe ne voit rien venir.",
    intro:
      "Les pannes coûteuses sont rarement des pics. Ce sont des dérives lentes qui restent sous le seuil jusqu’au point de rupture.",
    items: [
      {
        title: "Dérives lentes",
        body: "Une fuite mémoire qui gagne 0,3 % par minute reste sous les 90 % pendant des heures, puis fait tomber le service.",
      },
      {
        title: "Fausses alertes",
        body: "Les sauvegardes et les compilations nocturnes franchissent les seuils sans incident. À force, on ignore les alertes.",
      },
      {
        title: "Réaction tardive",
        body: "Quand la règle statique se déclenche enfin, la base est saturée et les utilisateurs voient déjà des erreurs.",
      },
    ],
  },
  demo: {
    eyebrow: "La preuve",
    title: "La même série, trois lectures.",
    intro:
      "Rejouez un épisode de saturation CPU. EWMA repère la dérive bien avant que la ligne des 90 % ne soit franchie.",
    protocol: "Lire le protocole complet",
  },
  methods: {
    eyebrow: "Trois méthodes",
    title: "Chacune répond à une question différente.",
    intro:
      "Vigil ne remplace pas une méthode par une autre : il les fait cohabiter sur le même flux de mesures.",
    items: [
      {
        name: "Seuils fixes",
        tag: "La règle simple",
        body: "Ouvre un incident quand toutes les mesures d’une fenêtre dépassent un seuil. Prévisible, mais aveugle aux dérives lentes et bavard sur les pics.",
        signal: "cpu > 85 % · 300 s",
      },
      {
        name: "EWMA",
        tag: "La dérive",
        body: "Compare chaque mesure à une référence exponentielle et à sa variabilité récente. Détecte l’écart avant le seuil, sans apprendre de modèle.",
        signal: "écart > max(12, 4σ)",
      },
      {
        name: "Isolation Forest",
        tag: "Les combinaisons",
        body: "Apprend les combinaisons CPU / RAM / disque / réseau normales et signale celles qui sortent du lot. Multivarié, il attrape ce qu’une règle par métrique ne voit pas.",
        signal: "6 dimensions · 150 arbres",
      },
    ],
  },
  architecture: {
    eyebrow: "Le pipeline",
    title: "De la mesure à l’incident.",
    intro: "Un agent, une API, deux moteurs de détection, une interface. Rien de plus.",
    steps: [
      {
        stage: "Collecte",
        title: "Agent",
        body: "L’agent échantillonne CPU, RAM, disque et réseau toutes les 10 s et signe chaque envoi avec sa clé.",
        detail: "agent → métriques",
      },
      {
        stage: "Transport",
        title: "API",
        body: "Fastify authentifie l’agent, valide la mesure et l’écrit dans PostgreSQL.",
        detail: "POST /api/v1/ingest",
      },
      {
        stage: "Analyse",
        title: "Détection",
        body: "Seuils fixes, EWMA et Isolation Forest tournent sur le même flux. Heartbeat surveille les agents silencieux.",
        detail: "3 méthodes",
      },
      {
        stage: "Décision",
        title: "Triage",
        body: "Les incidents arrivent en direct dans le tableau de bord, avec la méthode, la métrique et la sévérité.",
        detail: "WebSocket → interface",
      },
    ],
  },
  results: {
    eyebrow: "Résultats",
    title: "Mesuré, pas promis.",
    note: "Campagne synthétique · 12 essais · horloge contrôlée · 30 novembre 2026",
    columns: ["Méthode", "Détectés", "Délai moyen", "Attribués / observés"],
    rows: [
      ["Seuils fixes", "9/9", "403,3 s", "9/9"],
      ["EWMA", "9/9", "0 s", "9/9"],
      ["Isolation Forest", "9/9", "102,2 s", "21/25"],
      ["Heartbeat", "3/3", "70 s", "3/3"],
    ],
    footnote:
      "Les essais sur machine réelle restent à mener. Les conditions, les réglages et les limites sont documentés dans le protocole.",
    link: "Lire le protocole",
  },
  cta: {
    title: "Prêt à voir ce que vos seuils ratent ?",
    body: "Créez un espace, ajoutez un serveur et laissez l’agent envoyer ses premières mesures.",
    primary: "Créer un compte",
    secondary: "Ouvrir le tableau de bord",
  },
  footer: {
    tagline: "Supervision de serveurs et détection d’anomalies.",
    docs: "Documentation",
    protocol: "Protocole",
    github: "GitHub",
    credit: "Projet M1 · Toky-Andry",
  },
};

const en: Copy = {
  htmlLang: "en",
  nav: {
    problem: "Problem",
    demo: "Demo",
    methods: "Methods",
    results: "Results",
    docs: "Docs",
    experience: "Experience",
  },
  header: {
    login: "Sign in",
    dashboard: "Dashboard",
    register: "Create account",
    language: "Language",
  },
  hero: {
    badge: "EWMA · Isolation Forest · Heartbeat",
    title: "See the failure",
    accent: "before it lands.",
    subtitle:
      "Vigil monitors your servers and catches the drifts that static thresholds miss.",
    primary: "Enter the dashboard",
    secondary: "See the experience",
    github: "GitHub",
    globeLabel: "8 regions · live traffic",
    stats: [
      { value: "10 s", label: "between samples" },
      { value: "3", label: "detection methods" },
      { value: "1", label: "agent per server" },
    ],
  },
  problem: {
    eyebrow: "The problem",
    title: "A static threshold sees nothing coming.",
    intro:
      "Expensive outages are rarely spikes. They are slow drifts that stay under the line until the breaking point.",
    items: [
      {
        title: "Slow drifts",
        body: "A memory leak gaining 0.3% a minute stays under 90% for hours, then takes the service down.",
      },
      {
        title: "False alarms",
        body: "Nightly backups and builds cross static lines with no incident. Eventually, alerts get ignored.",
      },
      {
        title: "Late reaction",
        body: "By the time the static rule trips, the database is saturated and users already see errors.",
      },
    ],
  },
  demo: {
    eyebrow: "The proof",
    title: "One series, three readings.",
    intro:
      "Replay a CPU saturation episode. EWMA catches the drift long before the 90% line is crossed.",
    protocol: "Read the full protocol",
  },
  methods: {
    eyebrow: "Three methods",
    title: "Each answers a different question.",
    intro:
      "Vigil does not replace one method with another: it runs them side by side on the same stream.",
    items: [
      {
        name: "Static thresholds",
        tag: "The simple rule",
        body: "Opens an incident when every sample in a window crosses a threshold. Predictable, but blind to slow drifts and noisy on spikes.",
        signal: "cpu > 85% · 300 s",
      },
      {
        name: "EWMA",
        tag: "The drift",
        body: "Compares each sample to an exponential baseline and its recent variability. Catches the gap before the threshold, with no model to train.",
        signal: "gap > max(12, 4σ)",
      },
      {
        name: "Isolation Forest",
        tag: "The combinations",
        body: "Learns normal CPU / RAM / disk / network combinations and flags the outliers. Multivariate: it catches what per-metric rules cannot.",
        signal: "6 features · 150 trees",
      },
    ],
  },
  architecture: {
    eyebrow: "The pipeline",
    title: "From sample to incident.",
    intro: "One agent, one API, two detection engines, one interface. Nothing more.",
    steps: [
      {
        stage: "Collection",
        title: "Agent",
        body: "The agent samples CPU, memory, disk and network every 10 s, signing each payload with its own key.",
        detail: "agent → metrics",
      },
      {
        stage: "Transport",
        title: "API",
        body: "Fastify authenticates the agent, validates the sample and writes it to PostgreSQL.",
        detail: "POST /api/v1/ingest",
      },
      {
        stage: "Analysis",
        title: "Detection",
        body: "Static rules, EWMA and Isolation Forest run on the same stream. Heartbeat watches silent agents.",
        detail: "3 methods",
      },
      {
        stage: "Decision",
        title: "Triage",
        body: "Incidents reach the dashboard live, with their method, metric and severity.",
        detail: "WebSocket → UI",
      },
    ],
  },
  results: {
    eyebrow: "Results",
    title: "Measured, not promised.",
    note: "Synthetic campaign · 12 trials · controlled clock · 30 November 2026",
    columns: ["Method", "Detected", "Mean delay", "Attributed / observed"],
    rows: [
      ["Static thresholds", "9/9", "403.3 s", "9/9"],
      ["EWMA", "9/9", "0 s", "9/9"],
      ["Isolation Forest", "9/9", "102.2 s", "21/25"],
      ["Heartbeat", "3/3", "70 s", "3/3"],
    ],
    footnote:
      "Real-machine trials are still ahead. Conditions, settings and limits are documented in the protocol.",
    link: "Read the protocol",
  },
  cta: {
    title: "Ready to see what your thresholds miss?",
    body: "Create a workspace, add a server and let the agent send its first samples.",
    primary: "Create an account",
    secondary: "Open the dashboard",
  },
  footer: {
    tagline: "Server monitoring and anomaly detection.",
    docs: "Documentation",
    protocol: "Protocol",
    github: "GitHub",
    credit: "M1 project · Toky-Andry",
  },
};

export const landingCopy: Record<Locale, Copy> = { fr, en };
