"use client";

import { useState } from "react";
import { Activity, CircleAlert, Cpu, Terminal } from "lucide-react";
import styles from "./landing.module.css";

const machines = [
  { name: "web-01", role: "Serveur web", ram: "5,8 / 8 Go",
    cpu: [21,22,21,24,22,19,22,21,25,23,22,22,23,22,25,24,26,27,26,28,31,43,56,61,67,71,75,82,85,88,94,96,93,95,91,90] },
  { name: "api-02", role: "API applicative", ram: "2,1 / 8 Go",
    cpu: [19,21,24,22,20,25,22,23,24,25,20,23,26,21,22,24,28,30,26,25,24,31,29,24,22,25,23,27,28,24,25,22,24,23,25,24] },
  { name: "db-01", role: "PostgreSQL", ram: "4,2 / 16 Go",
    cpu: [32,33,31,35,32,33,34,31,36,38,34,33,35,36,32,30,31,35,38,40,37,39,36,35,39,41,38,34,37,39,40,42,38,36,37,39] },
];
const threshold = 85;

export function TelemetryPreview() {
  const [selected, setSelected] = useState(0);
  const machine = machines[selected];
  const initial = machine.cpu.slice(0, 12);
  const baseline = initial.reduce((sum, value) => sum + value, 0) / initial.length;
  const rise = machine.cpu.findIndex(value => value > baseline + 15);
  const points = machine.cpu.map((value, index) => `${index * 1000 / (machine.cpu.length - 1)},${100 - value}`).join(" ");
  return (
    <div className={styles.terminal} id="demo" aria-label="Démonstration interactive de télémétrie">
      <div className={styles.terminalBar}>
        <span className={styles.windowDots} aria-hidden="true"><i /><i /><i /></span>
        <span><Terminal size={14} /> vigil / infrastructure</span>
        <span className={styles.sample}><i /> Données simulées</span>
      </div>
      <div className={styles.terminalBody}>
        <div className={styles.machines} role="group" aria-label="Choisir le serveur du graphique">
          {machines.map((server, index) => {
            const cpu = server.cpu[server.cpu.length - 1];
            const high = cpu > threshold;
            return (
              <button type="button" key={server.name} aria-pressed={index === selected} aria-controls="telemetry-chart"
                className={styles.machine} data-high={high} onClick={() => setSelected(index)}>
                <span className={styles.machineHead}><strong><i />{server.name}</strong><small>{high ? "Alerte CPU" : "Normal"}</small></span>
                <span className={styles.role}>{server.role}</span>
                <span className={styles.machineStat}><span>CPU</span><b>{cpu} %</b></span>
                <span className={styles.track}><i style={{ width: `${cpu}%` }} /></span>
                <span className={styles.machineStat}><span>RAM</span>{server.ram}</span>
              </button>
            );
          })}
        </div>
        <figure id="telemetry-chart" className={styles.chart}>
          <figcaption><strong><Activity size={16} /> Activité CPU <span>/ {machine.name}</span></strong><span>Fenêtre de 15 min</span></figcaption>
          <div className={styles.legend}><span><i />CPU</span><span><i />Moyenne initiale</span><span><i />Seuil de 85 %</span></div>
          <div className={styles.plot}>
            <div className={styles.axis} aria-hidden="true">{[100, 75, 50, 25, 0].map(v => <span key={v}>{v} %</span>)}</div>
            <div className={styles.plotArea}><svg viewBox="0 0 1000 100" preserveAspectRatio="none" role="img" aria-label={`Charge CPU simulée de ${machine.name}, entre ${Math.min(...machine.cpu)} et ${Math.max(...machine.cpu)} pour cent. Moyenne des douze premières mesures : ${Math.round(baseline)} pour cent.`}>
              <defs><linearGradient id="cpu-fill" x2="0" y2="1"><stop stopColor="#388aff" stopOpacity=".38" /><stop offset="1" stopColor="#388aff" stopOpacity=".02" /></linearGradient></defs>
              {[0,25,50,75,100].map(y => <line key={y} x1="0" x2="1000" y1={y} y2={y} stroke="#273044" vectorEffect="non-scaling-stroke" />)}
              <polygon fill="url(#cpu-fill)" points={`0,100 ${points} 1000,100`} />
              <line x1="0" x2="1000" y1={100-baseline} y2={100-baseline} stroke="#91a2ba" strokeDasharray="3 5" vectorEffect="non-scaling-stroke" />
              <line x1="0" x2="1000" y1={100-threshold} y2={100-threshold} stroke="#f17273" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
              <polyline points={points} stroke="#5aabff" strokeWidth="2" strokeLinejoin="round" fill="none" vectorEffect="non-scaling-stroke" />
            </svg>
            {rise >= 0 && <span className={styles.annotation} style={{ left: `${rise * 100 / (machine.cpu.length - 1)}%`, bottom: `${machine.cpu[rise]}%` }}>
              Hausse à {machine.cpu[rise]} %
            </span>}
            </div>
          </div>
          <div className={styles.times} aria-hidden="true"><span>14:00</span><span>14:05</span><span>14:10</span><span>14:15</span></div>
          <p className={styles.chartNote} aria-live="polite">{selected === 0 ? <><CircleAlert size={14} /> Le CPU dépasse le seuil de 85 % en fin de fenêtre.</> : <><Cpu size={14} /> Le CPU reste sous le seuil sur toute la fenêtre.</>}</p>
        </figure>
      </div>
    </div>
  );
}
