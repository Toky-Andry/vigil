"use client";

import { type CSSProperties, useEffect, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import styles from "./landing.module.css";

const machines = [
  { name: "web-01", host: "10.0.1.12", role: "Ubuntu 22.04", ram: "6.1/8.0 GB", load: "14.28", cores: 4, signal: "CPU Saturation",
    cpu: [38,39,40,41,41,40,39,38,39,41,43,42,41,41,42,43,42,41,40,39,41,42,44,45,47,50,55,62,70,78,84,88,91,92,93,94.2,86,77,66,54,50,47,44] },
  { name: "api-02", host: "10.0.2.48", role: "Debian 12", ram: "4.2/16.0 GB", load: "2.15", cores: 8, signal: "API Workload",
    cpu: [13,14,15,16,16,14,13,14,17,18,17,16,14,15,16,18,19,17,16,17,19,21,20,18,17,17,16,15,14,15,16,17,16] },
  { name: "db-01", host: "10.0.4.11", role: "PostgreSQL", ram: "18.4/32.0 GB", load: "4.80", cores: 16, signal: "Database Workload",
    cpu: [38,39,40,42,43,42,41,39,38,41,44,46,47,45,44,41,42,44,47,49,50,52,51,49,48,47,46,45,47,48,49.1] },
];

const staticThreshold = 90;
const sampleMs = 500;
const replayStart = Date.UTC(2026, 0, 1, 14, 31, 54, 500);
const timeAt = (index: number) => new Date(replayStart + index * sampleMs).toISOString().slice(11, 21);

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

export function TelemetryPreview() {
  const [selected, setSelected] = useState(0);
  const [replay, setReplay] = useState(0);
  const plotRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const plot = plotRef.current;
    if (!plot || !("IntersectionObserver" in window)) return;
    plot.dataset.playback = "waiting";
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        plot.dataset.playback = "playing";
        observer.disconnect();
      }
    }, { threshold: 0.15 });
    observer.observe(plot);
    return () => observer.disconnect();
  }, [selected, replay]);
  const machine = machines[selected];
  const { baseline, firstDrift } = previewSeries(machine.cpu);
  const breach = machine.cpu.findIndex(value => value >= staticThreshold);
  const recovery = breach < 0 ? -1 : machine.cpu.findIndex((value, index) => index > breach && value < staticThreshold);
  // The line reaches the threshold between the two readings that bracket it.
  let crossing = breach;
  if (breach > 0) {
    const previous = machine.cpu[breach - 1];
    crossing = breach - 1 + (staticThreshold - previous) / (machine.cpu[breach] - previous);
  }
  const floor = selected === 0 ? 25 : 0;
  const progress = (index: number) => index / (machine.cpu.length - 1);
  const x = (index: number) => progress(index) * 100;
  const y = (value: number) => (100 - value) * 100 / (100 - floor);
  const points = (values: number[]) => values.map((value, index) => `${10 * x(index)},${y(value)}`).join(" ");
  const chartLabel = [
    firstDrift >= 0 && `EWMA drift at ${timeAt(firstDrift)}.`,
    crossing >= 0 && `The trace reaches ${staticThreshold}% at ${timeAt(crossing)}.`,
  ].filter(Boolean).join(" ") || "CPU usage stays within its normal range throughout the sample.";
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
  return (
    <div id="demo" className="scroll-mt-4 rounded-lg border border-(--line) bg-(--surface) p-2 font-mono text-xs shadow-lg sm:p-4 lg:p-5" role="region" tabIndex={-1} aria-label="Interactive simulated telemetry">
      <div className="flex min-h-7 items-center gap-2 border-b border-(--line) pb-2 text-slate-300 sm:min-h-9 sm:gap-3 sm:pb-3">
        <span className={styles.windowDots} aria-hidden="true"><i /><i /><i /></span>
        <span className="min-w-0 text-[10px] sm:text-[11px]">cluster-us-east <span className="text-slate-500">{"//"}</span> production-fleet</span>
        <button type="button" className={`${styles.touchTarget} group ml-auto shrink-0 cursor-pointer`} onClick={() => setReplay(value => value + 1)} title="Replay the simulated stream" aria-label="Replay the simulated stream">
          <span className="inline-flex min-h-6 items-center gap-1 rounded border border-emerald-900 bg-[#10271f] px-1.5 text-[10px] text-emerald-300 group-hover:border-emerald-600"><RotateCcw size={11} /> Demo replay</span>
        </button>
        <time className="hidden text-[10px] text-slate-400 sm:block">14:32:45 UTC</time>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-1 sm:mt-3 sm:gap-3" role="group" aria-label="Select a server">
        {machines.map((server, index) => {
          const high = index === 0;
          const reading = high ? Math.max(...server.cpu) : server.cpu[server.cpu.length - 1];
          return <button type="button" key={server.name} aria-pressed={selected === index} aria-controls="telemetry-chart"
            className={`${styles.machine} relative min-w-0 cursor-pointer rounded border p-1.5 text-left sm:px-3 sm:py-3 lg:p-3.5`} data-high={high} onClick={() => setSelected(index)}>
            <strong className="flex items-center gap-1 text-xs sm:gap-1.5 sm:text-sm"><i />{server.name}</strong><small className={styles.status}>{high ? "Anomaly triggered" : "Nominal"}</small>
            <span className="mt-1 mb-2 hidden text-[11px] text-(--muted) sm:block">{server.host} • {server.role}</span>
            <span className="mt-1 flex flex-wrap items-center justify-between gap-x-1 text-[10px] text-slate-300 sm:mt-0 sm:text-[11px]"><span>CPU Usage</span><b>{reading.toFixed(1)}%<span className="hidden sm:inline"> ({(reading * server.cores / 100).toFixed(2)}c)</span></b></span>
            <span className={`${styles.track} mt-1 mb-0.5 block h-1 overflow-hidden rounded bg-slate-800 sm:mb-1.5`}><i style={{ width: `${reading}%` }} /></span>
            <span className="hidden flex-wrap justify-between gap-x-1 text-[10px] text-slate-300 sm:flex"><span>RAM: {server.ram}</span><span>Load: {server.load}</span></span>
          </button>;
        })}
      </div>
      <figure id="telemetry-chart" className="mt-2 rounded border border-(--line) bg-(--canvas) px-2 pt-2.5 pb-4 sm:mt-4 sm:px-4 sm:pt-3.5 sm:pb-7" aria-label={`Simulated CPU telemetry for ${machine.name}`}>
        <figcaption className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5 text-[10px] text-(--muted) sm:text-[11px]">
          <div><strong className="block font-sans text-xs font-semibold text-white sm:inline sm:text-sm">Telemetry Stream: {machine.name} {machine.signal}</strong> <small className="text-[10px]">(500ms sample frequency)</small>
            <p>{firstDrift >= 0 ? `Static alert threshold set at 90.0% — EWMA detected drift at ${machine.cpu[firstDrift].toFixed(1)}%.` : "The telemetry stream tracks the EWMA baseline within the expected range."}</p>
          </div>
          <div className={`${styles.legend} flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] sm:gap-x-3`}><span><i />Telemetry</span><span><i />EWMA Baseline</span><span><i />Static Threshold [90%]</span></div>
        </figcaption>
        <div key={`${selected}-${replay}`} ref={plotRef} style={cueStyles} className={`${styles.plot} relative mt-3 grid grid-cols-[1.7rem_minmax(0,1fr)] gap-x-1 sm:mt-6 sm:mr-3 sm:grid-cols-[2rem_minmax(0,1fr)] sm:gap-x-2`}>
          <div className="flex flex-col justify-between text-right text-[9px] leading-none text-slate-400 sm:text-[10px]" aria-hidden="true">{[100,75,50,25,0].filter(v => v >= floor).map(v => <span key={v}>{v}%</span>)}</div>
          <div className="relative h-24 min-w-0 sm:h-32">
            <svg className="block size-full" viewBox="0 0 1000 100" preserveAspectRatio="none" role="img" aria-label={chartLabel}>
              <defs><linearGradient id="drift-zone" x2="0" y2="1"><stop stopColor="#ef4444" stopOpacity=".20" /><stop offset="1" stopColor="#ef4444" stopOpacity=".03" /></linearGradient></defs>
              {[100,75,50,25,0].filter(v => v >= floor).map(v => <line key={v} x1="0" x2="1000" y1={y(v)} y2={y(v)} stroke="#273044" strokeDasharray="4 5" vectorEffect="non-scaling-stroke" />)}
              {firstDrift >= 0 && recovery > firstDrift && <g className={styles.zone}>
                <rect x={10*x(firstDrift)} width={10*(x(recovery)-x(firstDrift))} height="100" fill="url(#drift-zone)" />
                {[firstDrift,recovery].map(i => <line key={i} x1={10*x(i)} x2={10*x(i)} y1="0" y2="100" stroke="#eb5757" strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />)}
              </g>}
              <polyline points={points(baseline)} fill="none" stroke="#8893a7" strokeDasharray="5 5" vectorEffect="non-scaling-stroke" />
              <line x1="0" x2="1000" y1={y(staticThreshold)} y2={y(staticThreshold)} stroke="#ef5b5b" strokeDasharray="6 5" vectorEffect="non-scaling-stroke" />
              <polyline className={styles.trace} points={points(machine.cpu)} fill="none" stroke="#63afff" strokeWidth="2.4" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            </svg>
            {firstDrift >= 0 && <span className={styles.driftMarker} aria-hidden="true" />}
            {crossing >= 0 && <span className={styles.thresholdMarker} aria-hidden="true" />}
          </div>
          {firstDrift >= 0 && <div className={styles.annotation}>
            <strong>EWMA Drift Trigger: {timeAt(firstDrift)}</strong>
            <span>+{(machine.cpu[firstDrift] - baseline[firstDrift]).toFixed(1)} pts{crossing > firstDrift && ` · ${((crossing - firstDrift) * sampleMs / 1000).toFixed(1)}s before 90%`}</span>
          </div>}
        </div>
      </figure>
    </div>
  );
}
