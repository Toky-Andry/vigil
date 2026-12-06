"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useId, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Eye, Pause, Play, RotateCcw, ShieldAlert } from "lucide-react";
import { DocumentLang } from "@/components/landing/document-lang";
import {
  DEMO_SERVERS,
  DURATIONS,
  PHASE_ORDER,
  SCENARIO_SERVER_ID,
  buildCpuSeries,
  metricFor,
  nextPhase,
  serverById,
  statusFor,
  type Phase,
  type ServerStatus,
} from "@/lib/experience-data";
import { experienceCopy } from "@/lib/experience-copy";
import type { Locale } from "@/lib/landing-copy";
import styles from "./experience.module.css";

const PROTOCOL_URL =
  "https://github.com/Toky-Andry/vigil/blob/main/services/anomaly/README.md";

const STATUS_COLORS: Record<ServerStatus, string> = {
  healthy: "#67e8f9",
  warning: "#fbbf24",
  critical: "#fb7185",
};

const ExperienceScene = dynamic(
  () => import("./experience-scene").then((module) => module.ExperienceScene),
  {
    ssr: false,
    loading: () => (
      <div className={styles.sceneLoading} aria-hidden="true">
        <span />
      </div>
    ),
  },
);

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  return reduced;
}

export function ExperiencePage({ locale }: { locale: Locale }) {
  const t = experienceCopy[locale];
  const reduced = useReducedMotion();
  const [phase, setPhase] = useState<Phase>("alert");
  const [playing, setPlaying] = useState(false);
  const [started, setStarted] = useState(false);
  const [selectedId, setSelectedId] = useState(SCENARIO_SERVER_ID);
  const [focusNonce, setFocusNonce] = useState(0);
  const [tick, setTick] = useState(0);

  const selected = serverById(selectedId) ?? DEMO_SERVERS[0];
  const metrics = metricFor(selected, phase);
  const status = statusFor(selected, phase);
  const phaseIndex = PHASE_ORDER.indexOf(phase);
  const series = useMemo(
    () => buildCpuSeries(selected, phase, tick),
    [selected, phase, tick],
  );

  useEffect(() => {
    if (!playing || reduced) return;
    const timer = window.setTimeout(() => {
      setPhase((current) => nextPhase(current));
      setTick((value) => value + 1);
    }, DURATIONS[phase]);
    return () => window.clearTimeout(timer);
  }, [playing, phase, reduced]);

  useEffect(() => {
    if (reduced) setPlaying(false);
  }, [reduced]);

  useEffect(() => {
    if (!started || reduced || phase !== "alert") return;
    setSelectedId(SCENARIO_SERVER_ID);
    setFocusNonce((value) => value + 1);
  }, [phase, started, reduced]);

  function selectServer(id: string) {
    setSelectedId(id);
    setFocusNonce((value) => value + 1);
  }

  function startScenario() {
    setStarted(true);
    setPhase("baseline");
    setPlaying(true);
    setSelectedId(SCENARIO_SERVER_ID);
    setFocusNonce((value) => value + 1);
    setTick((value) => value + 1);
  }

  function togglePlay() {
    if (reduced) return;
    if (!started) {
      startScenario();
      return;
    }
    setPlaying((value) => !value);
  }

  function jumpToPhase(next: Phase) {
    setStarted(true);
    setPhase(next);
    setPlaying(false);
    setTick((value) => value + 1);
  }

  const playLabel = !started
    ? t.scenario.play
    : playing
      ? t.scenario.pause
      : t.scenario.resume;

  return (
    <div className={styles.page} lang={t.htmlLang}>
      <DocumentLang lang={t.htmlLang} />

      <div className={styles.sceneWrap}>
        <ExperienceScene
          locale={locale}
          phase={phase}
          selectedId={selectedId}
          focusNonce={focusNonce}
          reduced={reduced}
          onSelect={selectServer}
        />
      </div>
      <div className={styles.vignette} aria-hidden="true" />

      <header className={styles.header}>
        <Link href={locale === "fr" ? "/" : "/en"} className={styles.brand}>
          <span className={styles.logo}>
            <Eye size={15} />
          </span>
          <span>Vigil</span>
          <span className={styles.crumb}>/ {t.header.experience}</span>
        </Link>

        <div className={styles.headerActions}>
          <div className={styles.lang} role="group" aria-label={t.header.language}>
            <a
              href="/experience"
              aria-current={locale === "fr" ? "page" : undefined}
              className={locale === "fr" ? styles.langActive : undefined}
            >
              FR
            </a>
            <a
              href="/en/experience"
              aria-current={locale === "en" ? "page" : undefined}
              className={locale === "en" ? styles.langActive : undefined}
            >
              EN
            </a>
          </div>
          <Link href={locale === "fr" ? "/" : "/en"} className={styles.back}>
            <ArrowLeft size={14} aria-hidden="true" />
            {t.header.back}
          </Link>
          <Link href="/dashboard" className={styles.dashboard}>
            {t.header.dashboard}
            <ArrowRight size={13} aria-hidden="true" />
          </Link>
        </div>
      </header>

      <aside className={styles.introPanel}>
        <p className={styles.eyebrow}>
          <span />
          {t.intro.eyebrow}
        </p>
        <h1>{t.intro.title}</h1>
        <p className={styles.introBody}>{t.intro.body}</p>
        <span className={styles.demoBadge}>
          <i />
          {t.intro.badge}
        </span>

        <section className={styles.scenario}>
          <div className={styles.scenarioHead}>
            <div>
              <strong>{t.scenario.title}</strong>
              <small>{t.scenario.subtitle}</small>
            </div>
            <button
              type="button"
              className={styles.playButton}
              onClick={togglePlay}
              disabled={reduced}
              aria-label={reduced ? t.scenario.reduced : playLabel}
            >
              {playing && !reduced ? <Pause size={12} /> : <Play size={12} />}
              <span>{reduced ? t.scenario.reduced : playLabel}</span>
            </button>
          </div>

          <div className={styles.timeline}>
            {PHASE_ORDER.map((item) => (
              <button
                key={item}
                type="button"
                className={styles.phase}
                data-active={item === phase}
                onClick={() => jumpToPhase(item)}
                aria-current={item === phase ? "step" : undefined}
              >
                <span>{t.phases[item].time}</span>
                <strong>{t.phases[item].label}</strong>
              </button>
            ))}
          </div>

          <p className={styles.scenarioNote}>
            <span
              className={styles.liveDot}
              data-playing={playing && !reduced}
            />
            {reduced
              ? t.scenario.reduced
              : playing
                ? t.scenario.live
                : t.scenario.paused}
            {" · "}
            {t.phases[phase].description}
          </p>

          <div className={styles.scenarioFoot}>
            <p>{t.scenario.note}</p>
            <button
              type="button"
              className={styles.replayButton}
              onClick={startScenario}
              disabled={reduced}
            >
              <RotateCcw size={12} aria-hidden="true" />
              {t.scenario.replay}
            </button>
          </div>
        </section>

        <section className={styles.fleet}>
          <div className={styles.fleetHead}>
            <span>{t.fleet.title}</span>
            <small>
              {DEMO_SERVERS.length} {t.fleet.countLabel}
            </small>
          </div>
          <div className={styles.serverList}>
            {DEMO_SERVERS.map((server) => {
              const serverStatus = statusFor(server, phase);
              const cpu = Math.round(metricFor(server, phase).cpu);
              return (
                <button
                  key={server.id}
                  type="button"
                  className={styles.serverRow}
                  data-selected={server.id === selectedId}
                  data-status={serverStatus}
                  onClick={() => selectServer(server.id)}
                >
                  <span className={styles.serverDot} />
                  <span className={styles.serverName}>
                    <strong>{server.name}</strong>
                    <small>{server.city[locale]}</small>
                  </span>
                  <span className={styles.serverCpu}>
                    {cpu}
                    <i>%</i>
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </aside>

      <aside className={styles.detailPanel} aria-live="polite">
        <div className={styles.panelHead}>
          <div>
            <p className={styles.panelEyebrow}>{t.panel.eyebrow}</p>
            <h2>{selected.name}</h2>
            <p className={styles.panelMeta}>
              {selected.city[locale]} · {t.roles[selected.role]}
            </p>
          </div>
          <span className={styles.statusBadge} data-status={status}>
            <i />
            {t.status[status]}
          </span>
        </div>

        <div className={styles.cpuHero}>
          <div className={styles.cpuNumber}>
            <span>{t.panel.cpu}</span>
            <strong>
              {Math.round(metrics.cpu)}
              <i>%</i>
            </strong>
          </div>
          <Sparkline values={series} color={STATUS_COLORS[status]} />
        </div>

        <div className={styles.metricGrid}>
          <Metric
            label={t.panel.ram}
            value={`${Math.round(metrics.ram)}%`}
            pct={metrics.ram}
            color="#4d8eff"
          />
          <Metric
            label={t.panel.disk}
            value={`${Math.round(metrics.disk)}%`}
            pct={metrics.disk}
            color="#a5b4fc"
          />
          <Metric
            label={t.panel.latency}
            value={`${Math.round(metrics.latency)} ms`}
            pct={Math.min(100, metrics.latency / 2)}
            color={status === "critical" ? "#fb7185" : "#67e8f9"}
          />
        </div>

        <div className={styles.ewma}>
          <div>
            <span>{t.panel.ewma}</span>
            <strong data-hot={metrics.ewma > 4}>+{metrics.ewma.toFixed(1)}σ</strong>
          </div>
          <div className={styles.ewmaTrack}>
            <i
              data-hot={metrics.ewma > 4}
              style={{ width: `${Math.min(100, (metrics.ewma / 10) * 100)}%` }}
            />
          </div>
        </div>

        {status !== "healthy" ? (
          <div className={styles.incident}>
            <span className={styles.incidentIcon}>
              <ShieldAlert size={15} />
            </span>
            <div>
              <strong>{t.panel.incidentTitle}</strong>
              <p>{t.panel.incidentBody}</p>
              <dl>
                <div>
                  <dt>{t.panel.detectedIn}</dt>
                  <dd>0 s</dd>
                </div>
                <div>
                  <dt>{t.panel.staticDelay}</dt>
                  <dd>483,9 s</dd>
                </div>
              </dl>
            </div>
          </div>
        ) : (
          <p className={styles.steady}>
            <span />
            {t.panel.steady}
          </p>
        )}

        <section className={styles.events}>
          <h3>{t.panel.events}</h3>
          <ol>
            {t.events.slice(0, phaseIndex + 1).map((event, index) => (
              <li key={event.title}>
                <span>{`0${index + 1}`}</span>
                <div>
                  <strong>{event.title}</strong>
                  <small>{event.detail}</small>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <Link href={`/servers/${selected.id}`} className={styles.openLink}>
          {t.panel.open}
          <ArrowRight size={13} aria-hidden="true" />
        </Link>
      </aside>

      <footer className={styles.bottomBar}>
        <div className={styles.legend}>
          {(["healthy", "warning", "critical"] as const).map((item) => (
            <span key={item}>
              <i data-status={item} />
              {t.legend[item]}
            </span>
          ))}
        </div>
        <span className={styles.hint}>{t.legend.hint}</span>
        <span className={styles.disclaimer}>{t.footer.note}</span>
        <a href={PROTOCOL_URL} className={styles.source}>
          {t.footer.source}
          <ArrowRight size={11} aria-hidden="true" />
        </a>
      </footer>
    </div>
  );
}

function Metric({
  label,
  value,
  pct,
  color,
}: {
  label: string;
  value: string;
  pct: number;
  color: string;
}) {
  return (
    <div className={styles.metric}>
      <div>
        <span>{label}</span>
        <strong>{value}</strong>
      </div>
      <div className={styles.metricTrack}>
        <i style={{ width: `${Math.min(100, Math.max(0, pct))}%`, background: color }} />
      </div>
    </div>
  );
}

function Sparkline({ values, color }: { values: number[]; color: string }) {
  const gradientId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const width = 240;
  const height = 60;
  const pad = 4;
  const coords = values.map((value, index) => {
    const x = (index / (values.length - 1)) * width;
    const y = height - pad - (Math.min(100, Math.max(0, value)) / 100) * (height - pad * 2);
    return [x, y] as const;
  });
  const line = coords
    .map(([x, y], index) => `${index === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`)
    .join(" ");
  const area = `${line} L${width},${height} L0,${height} Z`;
  const thresholdY = height - pad - 0.9 * (height - pad * 2);
  const last = coords[coords.length - 1] ?? [0, height];

  return (
    <svg
      className={styles.spark}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.32" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <line
        x1="0"
        x2={width}
        y1={thresholdY}
        y2={thresholdY}
        stroke="#fb7185"
        strokeOpacity="0.5"
        strokeDasharray="3 4"
        vectorEffect="non-scaling-stroke"
      />
      <path d={area} fill={`url(#${gradientId})`} />
      <path
        d={line}
        fill="none"
        stroke={color}
        strokeWidth="1.6"
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
      <circle cx={last[0]} cy={last[1]} r="2.4" fill={color} />
    </svg>
  );
}
