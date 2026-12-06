"use client";

import { type CSSProperties, useEffect, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import type { Locale } from "@/lib/landing-copy";
import styles from "./landing.module.css";

const machines = [
  {
    name: "web-01",
    host: "10.0.1.12",
    role: "Ubuntu 22.04",
    ram: "6.1/8.0 GB",
    load: "14.28",
    cores: 4,
    signalKey: "cpu" as const,
    cpu: [38, 39, 40, 41, 41, 40, 39, 38, 39, 41, 43, 42, 41, 41, 42, 43, 42, 41, 40, 39, 41, 42, 44, 45, 47, 50, 55, 62, 70, 78, 84, 88, 91, 92, 93, 94.2, 86, 77, 66, 54, 50, 47, 44],
  },
  {
    name: "api-02",
    host: "10.0.2.48",
    role: "Debian 12",
    ram: "4.2/16.0 GB",
    load: "2.15",
    cores: 8,
    signalKey: "api" as const,
    cpu: [13, 14, 15, 16, 16, 14, 13, 14, 17, 18, 17, 16, 14, 15, 16, 18, 19, 17, 16, 17, 19, 21, 20, 18, 17, 17, 16, 15, 14, 15, 16, 17, 16],
  },
  {
    name: "db-01",
    host: "10.0.4.11",
    role: "PostgreSQL",
    ram: "18.4/32.0 GB",
    load: "4.80",
    cores: 16,
    signalKey: "db" as const,
    cpu: [38, 39, 40, 42, 43, 42, 41, 39, 38, 41, 44, 46, 47, 45, 44, 41, 42, 44, 47, 49, 50, 52, 51, 49, 48, 47, 46, 45, 47, 48, 49.1],
  },
];

const demoCopy = {
  fr: {
    region: "cluster-eu-west // production-fleet",
    replay: "Rejouer le flux",
    selectServer: "Choisir un serveur",
    regionAria: "Télémétrie simulée interactive",
    cpuUsage: "Utilisation CPU",
    ram: "RAM",
    load: "Charge",
    anomaly: "Anomalie détectée",
    nominal: "Nominal",
    sample: "(1 mesure / 500 ms)",
    stream: (name: string, signal: string) => `Flux de télémétrie : ${name} · ${signal}`,
    thresholdNote: (value: string) => `Seuil statique à 90,0 % — EWMA détecte la dérive à ${value} %.`,
    rangeNote: "Le flux reste dans la plage attendue de la référence EWMA.",
    legendTelemetry: "Télémétrie",
    legendBaseline: "Référence EWMA",
    legendThreshold: "Seuil statique [90 %]",
    figureAria: (name: string) => `Télémétrie CPU simulée pour ${name}`,
    trigger: "Dérive EWMA",
    before: (seconds: string) => `${seconds} s avant 90 %`,
    driftSentence: (time: string) => `Dérive EWMA à ${time}.`,
    crossingSentence: (time: string, threshold: number) => `La courbe atteint ${threshold} % à ${time}.`,
    normalSentence: "L’utilisation CPU reste dans sa plage normale sur l’échantillon.",
    signals: { cpu: "Saturation CPU", api: "Charge API", db: "Charge base de données" },
  },
  en: {
    region: "cluster-eu-west // production-fleet",
    replay: "Replay the stream",
    selectServer: "Select a server",
    regionAria: "Interactive simulated telemetry",
    cpuUsage: "CPU usage",
    ram: "RAM",
    load: "Load",
    anomaly: "Anomaly triggered",
    nominal: "Nominal",
    sample: "(500 ms sample frequency)",
    stream: (name: string, signal: string) => `Telemetry stream: ${name} · ${signal}`,
    thresholdNote: (value: string) => `Static alert threshold at 90.0% — EWMA detects drift at ${value}%.`,
    rangeNote: "The stream stays within the expected EWMA baseline range.",
    legendTelemetry: "Telemetry",
    legendBaseline: "EWMA baseline",
    legendThreshold: "Static threshold [90%]",
    figureAria: (name: string) => `Simulated CPU telemetry for ${name}`,
    trigger: "EWMA drift",
    before: (seconds: string) => `${seconds}s before 90%`,
    driftSentence: (time: string) => `EWMA drift at ${time}.`,
    crossingSentence: (time: string, threshold: number) => `The trace reaches ${threshold}% at ${time}.`,
    normalSentence: "CPU usage stays within its normal range throughout the sample.",
    signals: { cpu: "CPU saturation", api: "API workload", db: "Database workload" },
  },
};

const staticThreshold = 90;
const sampleMs = 500;
const replayStart = Date.UTC(2026, 0, 1, 14, 31, 54, 500);
const timeAt = (index: number) =>
  new Date(replayStart + index * sampleMs).toISOString().slice(11, 21);

function previewSeries(samples: number[]) {
  let mean = samples[0];
  let firstDrift = -1;
  const baseline = samples.map((value, index) => {
    const expected = mean;
    if (Math.abs(value - mean) > 12) {
      if (firstDrift === -1) firstDrift = index;
    } else {
      mean += 0.2 * (value - mean);
    }
    return expected;
  });
  return { baseline, firstDrift };
}

export function TelemetryPreview({ locale = "fr" }: { locale?: Locale }) {
  const t = demoCopy[locale];
  const [selected, setSelected] = useState(0);
  const [replay, setReplay] = useState(0);
  const plotRef = useRef<HTMLDivElement>(null);

  const decimal = (value: number, digits = 1) =>
    value.toFixed(digits).replace(".", locale === "fr" ? "," : ".");

  useEffect(() => {
    const plot = plotRef.current;
    if (!plot || !("IntersectionObserver" in window)) return;
    plot.dataset.playback = "waiting";
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          plot.dataset.playback = "playing";
          observer.disconnect();
        }
      },
      { threshold: 0.15 },
    );
    observer.observe(plot);
    return () => observer.disconnect();
  }, [selected, replay]);

  const machine = machines[selected];
  const signal = t.signals[machine.signalKey];
  const { baseline, firstDrift } = previewSeries(machine.cpu);
  const breach = machine.cpu.findIndex((value) => value >= staticThreshold);
  const recovery =
    breach < 0
      ? -1
      : machine.cpu.findIndex((value, index) => index > breach && value < staticThreshold);

  // The line reaches the threshold between the two readings that bracket it.
  let crossing = breach;
  if (breach > 0) {
    const previous = machine.cpu[breach - 1];
    crossing = breach - 1 + (staticThreshold - previous) / (machine.cpu[breach] - previous);
  }

  const floor = selected === 0 ? 25 : 0;
  const progress = (index: number) => index / (machine.cpu.length - 1);
  const x = (index: number) => progress(index) * 100;
  const y = (value: number) => ((100 - value) * 100) / (100 - floor);
  const points = (values: number[]) =>
    values.map((value, index) => `${10 * x(index)},${y(value)}`).join(" ");

  const chartLabel =
    [
      firstDrift >= 0 && t.driftSentence(timeAt(firstDrift)),
      crossing >= 0 && t.crossingSentence(timeAt(crossing), staticThreshold),
    ]
      .filter(Boolean)
      .join(" ") || t.normalSentence;

  const cueStyles = {
    ...(firstDrift >= 0 && {
      "--drift-progress": progress(firstDrift),
      "--drift-x": `${x(firstDrift)}%`,
      "--drift-y": `${y(machine.cpu[firstDrift])}%`,
    }),
    ...(crossing >= 0 && {
      "--threshold-progress": progress(crossing),
      "--threshold-x": `${x(crossing)}%`,
      "--threshold-y": `${y(staticThreshold)}%`,
    }),
  } as CSSProperties;

  const now = new Date(replayStart + (machine.cpu.length - 1) * sampleMs);

  return (
    <div
      id="demo"
      className={`${styles.preview} scroll-mt-4`}
      role="region"
      tabIndex={-1}
      aria-label={t.regionAria}
    >
      <div className={styles.previewBar}>
        <span className={styles.windowDots} aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <span className={styles.previewRegion}>
          {t.region}
          <span>{"//"}</span>
        </span>
        <button
          type="button"
          className={styles.replay}
          onClick={() => setReplay((value) => value + 1)}
          title={t.replay}
          aria-label={t.replay}
        >
          <RotateCcw size={11} />
          {t.replay}
        </button>
        <time className={styles.previewTime}>{now.toISOString().slice(11, 19)} UTC</time>
      </div>

      <div className={styles.machineGrid} role="group" aria-label={t.selectServer}>
        {machines.map((server, index) => {
          const high = index === 0;
          const reading = high ? Math.max(...server.cpu) : server.cpu[server.cpu.length - 1];
          return (
            <button
              type="button"
              key={server.name}
              aria-pressed={selected === index}
              aria-controls="telemetry-chart"
              className={styles.machine}
              data-high={high}
              onClick={() => setSelected(index)}
            >
              <strong className={styles.machineName}>
                <i />
                {server.name}
              </strong>
              <small className={styles.status}>{high ? t.anomaly : t.nominal}</small>
              <span className={styles.machineMeta}>
                {server.host} • {server.role}
              </span>
              <span className={styles.machineReading}>
                <span>{t.cpuUsage}</span>
                <b>
                  {decimal(reading)}%<span> ({decimal((reading * server.cores) / 100, 2)}c)</span>
                </b>
              </span>
              <span className={styles.track}>
                <i style={{ width: `${reading}%` }} />
              </span>
              <span className={styles.machineDetails}>
                <span>
                  {t.ram}: {server.ram}
                </span>
                <span>
                  {t.load}: {server.load}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <figure
        id="telemetry-chart"
        className={styles.previewChart}
        aria-label={t.figureAria(machine.name)}
      >
        <figcaption className={styles.previewCaption}>
          <div>
            <strong>{t.stream(machine.name, signal)}</strong>
            <small>{t.sample}</small>
            <p>
              {firstDrift >= 0
                ? t.thresholdNote(decimal(machine.cpu[firstDrift]))
                : t.rangeNote}
            </p>
          </div>
          <div className={styles.legend}>
            <span>
              <i />
              {t.legendTelemetry}
            </span>
            <span>
              <i />
              {t.legendBaseline}
            </span>
            <span>
              <i />
              {t.legendThreshold}
            </span>
          </div>
        </figcaption>

        <div
          key={`${selected}-${replay}`}
          ref={plotRef}
          style={cueStyles}
          className={styles.plot}
        >
          <div className={styles.axis} aria-hidden="true">
            {[100, 75, 50, 25, 0]
              .filter((value) => value >= floor)
              .map((value) => (
                <span key={value}>{value}%</span>
              ))}
          </div>
          <div className={styles.plotArea}>
            <svg
              className={styles.plotSvg}
              viewBox="0 0 1000 100"
              preserveAspectRatio="none"
              role="img"
              aria-label={chartLabel}
            >
              <defs>
                <linearGradient id="drift-zone" x2="0" y2="1">
                  <stop stopColor="#ef4444" stopOpacity=".2" />
                  <stop offset="1" stopColor="#ef4444" stopOpacity=".03" />
                </linearGradient>
              </defs>
              {[100, 75, 50, 25, 0]
                .filter((value) => value >= floor)
                .map((value) => (
                  <line
                    key={value}
                    x1="0"
                    x2="1000"
                    y1={y(value)}
                    y2={y(value)}
                    stroke="#273044"
                    strokeDasharray="4 5"
                    vectorEffect="non-scaling-stroke"
                  />
                ))}
              {firstDrift >= 0 && recovery > firstDrift && (
                <g className={styles.zone}>
                  <rect
                    x={10 * x(firstDrift)}
                    width={10 * (x(recovery) - x(firstDrift))}
                    height="100"
                    fill="url(#drift-zone)"
                  />
                  {[firstDrift, recovery].map((index) => (
                    <line
                      key={index}
                      x1={10 * x(index)}
                      x2={10 * x(index)}
                      y1="0"
                      y2="100"
                      stroke="#eb5757"
                      strokeDasharray="4 3"
                      vectorEffect="non-scaling-stroke"
                    />
                  ))}
                </g>
              )}
              <polyline
                points={points(baseline)}
                fill="none"
                stroke="#8893a7"
                strokeDasharray="5 5"
                vectorEffect="non-scaling-stroke"
              />
              <line
                x1="0"
                x2="1000"
                y1={y(staticThreshold)}
                y2={y(staticThreshold)}
                stroke="#ef5b5b"
                strokeDasharray="6 5"
                vectorEffect="non-scaling-stroke"
              />
              <polyline
                className={styles.trace}
                points={points(machine.cpu)}
                fill="none"
                stroke="#63afff"
                strokeWidth="2.4"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            {firstDrift >= 0 && <span className={styles.driftMarker} aria-hidden="true" />}
            {crossing >= 0 && <span className={styles.thresholdMarker} aria-hidden="true" />}
          </div>
          {firstDrift >= 0 && (
            <div className={styles.annotation}>
              <strong>
                {t.trigger} · {timeAt(firstDrift)}
              </strong>
              <span>
                +{decimal(machine.cpu[firstDrift] - baseline[firstDrift])} pts
                {crossing > firstDrift &&
                  ` · ${t.before(decimal(((crossing - firstDrift) * sampleMs) / 1000))}`}
              </span>
            </div>
          )}
        </div>
      </figure>
    </div>
  );
}
