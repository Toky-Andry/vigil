"use client";

import dynamic from "next/dynamic";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Bell,
  Clock3,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  TriangleAlert,
} from "lucide-react";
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
  type SceneView,
  type ServerStatus,
} from "@/lib/experience-data";
import { experienceCopy } from "@/lib/experience-copy";
import { landingCopy, type Locale } from "@/lib/landing-copy";
import styles from "./landing.module.css";
import { needsLightRendering, useSceneActive } from "./use-scene-active";
import { FlightPreview } from "./globe-hero";
import { VisitButton } from "../experience/city-visit";
import { regions } from "@/lib/regions";

const PROTOCOL_URL =
  "https://github.com/Toky-Andry/vigil/blob/main/services/anomaly/README.md";

const STATUS_COLORS: Record<ServerStatus, string> = {
  healthy: "#67e8f9",
  warning: "#fbbf24",
  critical: "#fb7185",
};

const ExperienceScene = dynamic(
  () => import("@/components/experience/experience-scene").then((module) => module.ExperienceScene),
  {
    ssr: false,
    loading: () => <div className={styles.cityLoading} />,
  },
);

function useCompactScene() {
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    const query = window.matchMedia("(max-width: 900px), (pointer: coarse)");
    const update = () => setCompact(query.matches || needsLightRendering());
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  return compact;
}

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

export function LandingExperience({ locale }: { locale: Locale }) {
  const t = landingCopy[locale];
  const s = experienceCopy[locale];
  const reduced = useReducedMotion();
  const compact = useCompactScene();

  const [phase, setPhase] = useState<Phase>("alert");
  const [view, setView] = useState<SceneView>("city");
  const [isOverview, setIsOverview] = useState(true);
  const [overviewNonce, setOverviewNonce] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [started, setStarted] = useState(false);
  const [selectedId, setSelectedId] = useState(SCENARIO_SERVER_ID);
  const [focusNonce, setFocusNonce] = useState(0);
  const [tick, setTick] = useState(0);
  const remaining = useRef(DURATIONS[phase]);
  const [mounted, setMounted] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const visible = useSceneActive(stageRef);
  const selected = serverById(selectedId) ?? DEMO_SERVERS[0];
  const metrics = metricFor(selected, phase);
  const status = statusFor(selected, phase);
  const cpu = Math.round(metrics.cpu);
  const series = useMemo(
    () => buildCpuSeries(selected, phase, tick, 20),
    [selected, phase, tick],
  );
  const problemIcons = [TriangleAlert, Bell, Clock3];

  // La scène WebGL ne se charge qu'à l'approche de la section : la landing garde
  // un seul canvas actif pendant le hero.
  useEffect(() => {
    const node = stageRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setMounted(true);
          observer.disconnect();
        }
      },
      { rootMargin: "240px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    remaining.current = DURATIONS[phase];
  }, [phase, tick]);

  useEffect(() => {
    if (!playing || reduced || !visible) return;
    const start = performance.now();
    const timer = window.setTimeout(() => {
      setPhase((current) => nextPhase(current));
      setTick((value) => value + 1);
    }, remaining.current);
    return () => {
      window.clearTimeout(timer);
      remaining.current = Math.max(0, remaining.current - (performance.now() - start));
    };
  }, [playing, phase, tick, reduced, visible]);

  useEffect(() => {
    if (reduced) setPlaying(false);
  }, [reduced]);

  useEffect(() => {
    if (!started || reduced || phase !== "alert") return;
    setSelectedId(SCENARIO_SERVER_ID);
    setIsOverview(false);
    setFocusNonce((value) => value + 1);
  }, [phase, started, reduced]);

  function selectServer(id: string) {
    setSelectedId(id);
    setIsOverview(false);
    setFocusNonce((value) => value + 1);
  }

  function resetView() {
    setIsOverview(true);
    setOverviewNonce((value) => value + 1);
  }

  function startScenario() {
    setStarted(true);
    setPhase("baseline");
    setPlaying(true);
    setSelectedId(SCENARIO_SERVER_ID);
    setIsOverview(false);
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
    ? s.scenario.play
    : playing
      ? s.scenario.pause
      : s.scenario.resume;

  return (
    <section id="experience" className={`${styles.section} ${styles.experienceSection}`}>
      <div className={styles.wrap}>
        <div className={styles.sectionHead}>
          <p className={styles.eyebrow}>{t.problem.eyebrow}</p>
          <h2>{t.problem.title}</h2>
          <p>{t.problem.intro}</p>
        </div>

        <div className={styles.experienceGrid}>
          <div className={styles.problemColumn}>
            <FlightPreview locale={locale} />
            {t.problem.items.map((item, index) => {
              const Icon = problemIcons[index] ?? TriangleAlert;
              return (
                <article className={styles.card} key={item.title}>
                  <span className={styles.iconBox} data-tone={["danger", "amber", "blue"][index]}>
                    <Icon size={17} />
                  </span>
                  <h3>{item.title}</h3>
                  <p>{item.body}</p>
                </article>
              );
            })}
          </div>

          <div className={styles.cityColumn}>
            <div
              ref={stageRef}
              className={styles.cityStage}
              data-visible={mounted ? "true" : undefined}
              aria-label={s.intro.title}
            >
              <div className={styles.cityCanvas}>
                {mounted ? <ExperienceScene
                  locale={locale}
                  phase={phase}
                  view={view}
                  overview={isOverview}
                  overviewNonce={overviewNonce}
                  selectedId={selectedId}
                  focusNonce={focusNonce}
                  reduced={reduced}
                  visible={visible}
                  compact={compact}
                  onSelect={selectServer}
                /> : (
                  <div className={styles.cityLoading}>
                    <span />
                  </div>
                )}
              </div>

              <div className={styles.cityStageTop}>
                <span className={styles.clusterChip}>
                  <i />
                  cluster-eu-west <b>{"//"}</b> production-fleet
                </span>
                <div className={styles.viewSwitch} role="group" aria-label={s.view.label}>
                  {(["city", "graph"] as const).map((item) => (
                    <button
                      key={item}
                      type="button"
                      data-active={view === item}
                      aria-pressed={view === item}
                      onClick={() => setView(item)}
                    >
                      {s.view[item]}
                    </button>
                  ))}
                </div>
                {started && phase === "alert" && (
                  <div className={styles.cityToast} role="status">
                    <strong>{s.panel.incidentTitle}</strong>
                    <span>
                      {selected.name} · {s.panel.cpu} {cpu}%
                    </span>
                  </div>
                )}
              </div>

              <div className={styles.cityDetail}>
                <div className={styles.cityDetailHead}>
                  <span className={styles.cityStatus} data-status={status}>
                    <i />
                    {s.status[status]}
                  </span>
                  <small>{selected.city[locale]}</small>
                </div>
                <strong className={styles.cityName}>{selected.name}</strong>
                <p className={styles.cityRole}>{s.roles[selected.role]}</p>
                <div className={styles.cityNumbers}>
                  <div>
                    <span>{s.panel.cpu}</span>
                    <b>{cpu}%</b>
                  </div>
                  <div>
                    <span>{s.panel.ram}</span>
                    <b>{Math.round(metrics.ram)}%</b>
                  </div>
                  <div>
                    <span>{s.panel.disk}</span>
                    <b>{Math.round(metrics.disk)}%</b>
                  </div>
                  <div>
                    <span>{s.panel.ewma}</span>
                    <b data-hot={metrics.ewma > 4}>+{metrics.ewma.toFixed(1)}σ</b>
                  </div>
                </div>
                <CitySparkline values={series} color={STATUS_COLORS[status]} />
              </div>

              <div className={styles.cityStageBottom}>
                <div className={styles.cityPhases}>
                  {PHASE_ORDER.map((item) => (
                    <button
                      key={item}
                      type="button"
                      className={styles.cityPhase}
                      data-active={item === phase}
                      onClick={() => jumpToPhase(item)}
                      aria-current={item === phase ? "step" : undefined}
                    >
                      <span>{s.phases[item].time}</span>
                      <strong>{s.phases[item].label}</strong>
                    </button>
                  ))}
                </div>
                <div className={styles.cityActions}>
                  <button
                    type="button"
                    className={styles.cityReplay}
                    onClick={resetView}
                    aria-label={s.legend.global}
                  >
                    <Maximize2 size={12} aria-hidden="true" />
                    <span>{s.legend.global}</span>
                  </button>
                  <button
                    type="button"
                    className={styles.cityReplay}
                    onClick={startScenario}
                    disabled={reduced}
                  >
                    <RotateCcw size={12} aria-hidden="true" />
                    <span>{s.scenario.replay}</span>
                  </button>
                  <button
                    type="button"
                    className={styles.cityPlay}
                    onClick={togglePlay}
                    disabled={reduced}
                    aria-label={reduced ? s.scenario.reduced : playLabel}
                  >
                    {playing && !reduced ? <Pause size={12} /> : <Play size={12} />}
                    <span>{reduced ? s.scenario.reduced : playLabel}</span>
                  </button>
                </div>
              </div>
            </div>

            <div className={styles.cityDetailCompact}>
              <strong>{selected.name}</strong>
              <span>{s.status[status]}</span>
              <b>{cpu}%</b>
              <b data-hot={metrics.ewma > 4}>+{metrics.ewma.toFixed(1)}σ</b>
            </div>

            <VisitButton locale={locale} region={regions.find((region) => region.name === selected.city.fr) ?? regions[0]}
              metrics={{server:selected.name,cpu,ram:metrics.ram,disk:metrics.disk,critical:status==="critical"}} />
            <p className={styles.cityHint}>
              <span>{s.legend.hint}</span>
              <span>{s.footer.note}</span>
            </p>
          </div>
        </div>

        <div className={styles.proofBar}>
          <div className={styles.proofCopy}>
            <p className={styles.eyebrow}>{t.demo.eyebrow}</p>
            <h3>{t.demo.title}</h3>
            <p>{t.demo.intro}</p>
          </div>
          <div className={styles.proofMeta}>
            <span data-status={status}>
              <i />
              {selected.name} · {s.status[status]}
            </span>
            <span>
              {s.panel.cpu} <strong>{cpu}%</strong>
            </span>
            <span>
              {s.panel.ewma} <strong data-hot={metrics.ewma > 4}>+{metrics.ewma.toFixed(1)}σ</strong>
            </span>
          </div>
          <a href={PROTOCOL_URL} className={styles.proofCta}>
            {t.demo.protocol}
            <ArrowRight size={13} aria-hidden="true" />
          </a>
        </div>
      </div>
    </section>
  );
}

function CitySparkline({ values, color }: { values: number[]; color: string }) {
  const gradientId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const width = 200;
  const height = 38;
  const pad = 3;
  const coords = values.map((value, index) => {
    const x = (index / (values.length - 1)) * width;
    const y = height - pad - (Math.min(100, Math.max(0, value)) / 100) * (height - pad * 2);
    return [x, y] as const;
  });
  const line = coords
    .map(([x, y], index) => `${index === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`)
    .join(" ");
  const area = `${line} L${width},${height} L0,${height} Z`;
  const last = coords[coords.length - 1] ?? [0, height];

  return (
    <svg
      className={styles.citySpark}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.3" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${gradientId})`} />
      <path
        d={line}
        fill="none"
        stroke={color}
        strokeWidth="1.4"
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
      <circle cx={last[0]} cy={last[1]} r="2" fill={color} />
    </svg>
  );
}
