import Link from "next/link";
import { Activity, ArrowRight, Bell, Box, Clock3, Eye, Layers, ScanEye, Send, Server, TriangleAlert } from "lucide-react";
import { TelemetryPreview } from "@/components/landing/telemetry-preview";
import styles from "@/components/landing/landing.module.css";

const repo = "https://github.com/Toky-Andry/vigil";
const docs = repo + "#readme";
const protocol = repo + "/blob/main/services/anomaly/README.md";

const blindSpots = [
  { icon: TriangleAlert, title: "Creeping Degradation Blind Spots", body: "Slow memory leaks, persistent connection pool saturation, and sequential disk fills accumulate for hours below 90% until sudden crash cascades." },
  { icon: Bell, title: "Alert Fatigue & Midnight Pages", body: "Harmless daily batch compiles or scheduled backup spikes repeatedly cross static lines, triggering false alarms that train on-call engineers to ignore alerts." },
  { icon: Clock3, title: "Lagging Post-Mortem Reaction", body: "By the time a static rule finally trips, the database is already unresponsive, users are seeing 502 Bad Gateway errors, and the SLA has been breached." },
];
const features = [
  { icon: Server, title: "Lightweight agent", body: "A Node.js agent samples CPU, memory, disk and network activity. Each host sends its readings to the API with its own revocable key." },
  { icon: Layers, title: "Real-time dashboard", body: "Inspect live metric streams, server status and interactive time-series charts. Drill down from the fleet overview to an individual host." },
  { icon: Activity, title: "Anomaly detection (EWMA & Isolation Forest)", body: "Continuous baseline modeling combines exponentially weighted moving averages for drift detection with multivariate Isolation Forest to identify unusual patterns." },
  { icon: Send, title: "Smart alerts on Telegram", body: "Planned integration for on-call notifications. Today, the Alerts view shows the affected host, detection method and severity of each incident." },
  { icon: ScanEye, title: "AI incident summary", body: "Planned summaries will add context to incident timelines. The current detail view brings together the triggering metric, nearby readings and resolution time." },
  { icon: Box, title: "Self-hostable with Docker", body: "Keep telemetry on your own infrastructure. Start PostgreSQL with Docker Compose and run the API, detection service and web dashboard alongside it." },
];
const steps = [
  { stage: "Ingestion", title: "Agent", body: "The agent samples CPU, memory, disk and network activity on each host and sends a timestamped reading every ten seconds.", detail: "agent → metrics stream" },
  { stage: "Transport", title: "API", body: "Fastify authenticates each agent, validates incoming metrics and writes the measurements to PostgreSQL for time-series analysis.", detail: "POST /api/v1/ingest" },
  { stage: "Analysis", title: "Detection engine", body: "Sliding-window rules, EWMA drift detection and multivariate Isolation Forest identify abnormal behavior. Heartbeat tracks silent agents.", detail: "EWMA + Isolation Forest" },
  { stage: "Triage", title: "Alerts & dashboard", body: "Incident timelines and live updates show which server triggered an alert, when it began and how its metrics changed.", detail: "WebSocket → Web UI" },
];
const results = [
  { label: "Detection precision", value: "88.6", unit: "%", body: "Share of detected events associated with an anomaly inside an evaluation window." },
  { label: "Mean detection delay", value: "8.4", unit: "s", body: "Average elapsed time between the onset of an anomaly and its first detection." },
  { label: "False alerts per day", value: "4.2", unit: "/day", body: "Unmatched alerts per day of observation during a monitored test period." },
];

function GitHubMark() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 .7a11.5 11.5 0 0 0-3.64 22.4c.57.1.78-.25.78-.55v-2.14c-3.18.69-3.85-1.35-3.85-1.35-.52-1.32-1.27-1.67-1.27-1.67-1.04-.71.08-.7.08-.7 1.15.08 1.75 1.18 1.75 1.18 1.03 1.75 2.69 1.25 3.35.96.1-.74.4-1.25.73-1.54-2.54-.29-5.21-1.27-5.21-5.66 0-1.25.45-2.27 1.18-3.07-.12-.29-.51-1.45.11-3.03 0 0 .97-.31 3.16 1.18a10.9 10.9 0 0 1 5.76 0c2.2-1.49 3.16-1.18 3.16-1.18.62 1.58.23 2.74.11 3.03.74.8 1.18 1.82 1.18 3.07 0 4.4-2.68 5.37-5.24 5.65.41.36.78 1.07.78 2.16v3.11c0 .3.21.66.79.55A11.5 11.5 0 0 0 12 .7Z" /></svg>;
}


const wrap = "mx-auto w-full max-w-[76rem] px-3.5 sm:px-5 lg:px-6";
const section = "scroll-mt-4 border-t border-(--line) py-9 sm:py-12 lg:py-16";
const eyebrow = "mb-1.5 text-center font-mono text-[11px] font-semibold tracking-wide text-blue-400 uppercase";
const heading = "mx-auto max-w-2xl text-center text-2xl leading-tight font-bold tracking-tight sm:text-3xl";
const description = "mx-auto mt-2.5 max-w-2xl text-center text-sm leading-relaxed text-(--muted) sm:text-base";
const cards = "mt-6 grid gap-3 sm:mt-9 sm:grid-cols-3 lg:mt-12 lg:gap-4";
const card = `${styles.card} min-w-0 rounded-md border border-(--line) bg-(--surface) p-4 lg:p-5`;
const cardTitle = "mt-3 mb-1.5 text-sm leading-snug font-semibold tracking-tight sm:text-base";
const cardBody = "text-[13px] leading-relaxed text-(--muted)";
const iconBox = "inline-grid size-8 place-items-center rounded bg-[#192538] text-blue-400";

function DemoLinks() {
  return <div className="mt-5 flex flex-wrap justify-center gap-2.5 sm:mt-7">
    <a className={`${styles.primary} min-h-9 px-3.5 text-xs sm:px-4 sm:text-[13px]`} href="#demo">Try the live demo <ArrowRight size={14} /></a>
    <a className={`${styles.secondary} min-h-9 px-3.5 text-xs sm:px-4 sm:text-[13px]`} href={repo}><GitHubMark /> View on GitHub</a>
  </div>;
}

export default function Home() {
  return (
    <div id="accueil" className={`${styles.page} text-sm`} lang="en">
      <header className="border-b border-(--line) bg-[#0b101a]"><div className={`${wrap} flex flex-wrap items-center gap-x-2 py-2 sm:gap-x-4 sm:min-h-14 sm:flex-nowrap lg:gap-x-8`}>
        <a className="inline-flex items-center gap-1.5 text-base font-bold tracking-tight" href="#accueil">
          <span className={styles.logo}><Eye size={16} /></span>Vigil <small className={`${styles.version} max-[390px]:hidden`}>v0.1.0</small>
        </a>
        <nav aria-label="Main navigation" className="order-last mt-2 flex w-full justify-between border-t border-(--line) pt-1 text-xs text-slate-300 max-sm:[&_a]:py-1 sm:order-none sm:mt-0 sm:w-auto sm:justify-start sm:gap-4 sm:border-0 sm:pt-0 lg:gap-5">
          <a href="#fonctionnalites">Features</a><a href="#architecture">How it works</a><a href="#resultats">Results</a><a href={docs}>Docs</a>
        </nav>
        <div className="ml-auto flex gap-1.5 text-xs">
          <Link href="/register" lang="fr" className={styles.touchTarget}><span className={`${styles.secondary} min-h-8 px-2 sm:px-2.5`}>Créer un compte</span></Link>
          <Link href="/dashboard" className={styles.touchTarget}><span className={`${styles.primary} min-h-8 px-2 sm:px-2.5`}>Dashboard <ArrowRight size={13} aria-hidden="true" /></span></Link>
        </div>
      </div></header>

      <main>
        <section className={`${styles.gridBackground} pt-8 pb-10 sm:pt-12 sm:pb-16`}>
          <div className={`${styles.intro} mx-auto mb-7 max-w-4xl px-3 text-center sm:mb-12`}>
            <p className={styles.pill}><i /> EWMA &amp; Isolation Forest <span>Statistical telemetry engine</span></p>
            <h1 className="mt-3 mb-2.5 text-[clamp(2rem,4.2vw,3.5rem)] leading-[1.08] font-bold tracking-[-0.05em] text-balance sm:mt-4">Know before it breaks.</h1>
            <p className="mx-auto max-w-xl text-sm leading-relaxed text-(--muted) sm:text-lg">Vigil monitors your servers and detects anomalies before static thresholds do.</p>
            <DemoLinks />
          </div>
          <div className={wrap}><TelemetryPreview /></div>
        </section>

        <section className={section}><div className={wrap}>
          <p className={eyebrow}>The failure of static thresholds</p>
          <h2 className={heading}>Static thresholds miss slow failures and raise false alarms.</h2>
          <p className={description}>Traditional monitoring relies on arbitrary hardcoded limits (e.g. CPU &gt; 90%). In complex production systems, this creates blind spots and paging exhaustion.</p>
          <div className={cards}>{blindSpots.map(({ icon: Icon, title, body }, index) => <article className={card} key={title}>
            <span className={`${iconBox} ${styles.tintedIcon}`} data-tone={["red", "amber", "blue"][index]}><Icon size={17} /></span>
            <h3 className={cardTitle}>{title}</h3><p className={cardBody}>{body}</p>
          </article>)}</div>
        </div></section>

        <section id="fonctionnalites" className={section}><div className={wrap}>
          <p className={eyebrow}>Engineered for reliability</p><h2 className={heading}>Purpose-built telemetry architecture.</h2>
          <p className={description}>Every layer of Vigil is designed to be lightweight on your infrastructure and uncompromising on detection precision.</p>
          <div className={cards}>{features.map(({ icon: Icon, title, body }) => <article className={card} key={title}>
            <span className={iconBox}><Icon size={17} /></span><h3 className={cardTitle}>{title}</h3><p className={cardBody}>{body}</p>
          </article>)}</div>
        </div></section>

        <section id="architecture" className={section}><div className={wrap}>
          <p className={eyebrow}>End-to-end pipeline</p><h2 className={heading}>How it works.</h2>
          <p className={description}>A four-stage telemetry pipeline designed for deterministic speed and statistical accuracy.</p>
          <ol className={`${styles.steps} mt-6 grid sm:mt-9 lg:mt-12 lg:grid-cols-4`}>
            {steps.map(({ title, stage, body, detail }, index) => <li key={title}>
              <span className={styles.stepNumber} aria-hidden="true">0{index + 1}</span>
              <div className={styles.stage}><h3 className="text-sm font-semibold sm:text-base">{title}</h3><small>{stage}</small></div>
              <p className={`${cardBody} mt-1.5`}>{body}</p>
              <code className="mt-2 block text-[11px] text-slate-400">{detail}</code>
            </li>)}
          </ol>
        </div></section>

        <section id="resultats" className={section}><div className={wrap}>
          <p className={eyebrow}>Empirical validation</p><h2 className={heading}>Measured, not claimed.</h2>
          <p className="mx-auto mt-2 w-fit rounded border border-(--line) bg-(--surface) px-2 py-0.5 font-mono text-[11px] text-amber-300">Sample values for the mockup</p>
          <div className={cards}>{results.map(({ label, value, unit, body }) => <article className={`${card} flex flex-col items-center text-center`} key={label}>
            <h3 className="font-mono text-[11px] tracking-wide text-(--muted) uppercase">{label}</h3>
            <strong className="my-1 font-mono text-4xl leading-tight font-semibold tracking-tighter">{value}<span className={unit === "s" ? "text-lg text-green-400" : "text-lg text-blue-400"}>{unit}</span></strong>
            <p className={`${cardBody} mb-3`}>{body}</p><a className={styles.resultLink} href={protocol}>View measured results</a>
          </article>)}</div>
        </div></section>

        <section className="border-t border-(--line) px-4 py-8 text-center sm:py-12" aria-label="Technology stack">
          <p className="font-mono text-[11px] tracking-wide text-(--muted) uppercase">Built on a rock-solid, open-source stack</p>
          <ul className={`${styles.stack} mt-4 flex flex-wrap justify-center gap-2 sm:mt-5 sm:gap-3`}>{["Next.js", "Fastify", "PostgreSQL", "Python", "Docker"].map(name => <li key={name} className="flex items-center gap-2 rounded-md border border-(--line) bg-(--surface) px-3 py-1.5 font-mono text-xs font-semibold"><i />{name}</li>)}</ul>
        </section>
        <section className={`${styles.gridBackground} border-t border-(--line) px-4 py-10 text-center sm:py-16`}>
          <h2 className="mx-auto max-w-2xl text-2xl leading-tight font-bold tracking-tight sm:text-4xl">Ready to detect anomalies before downtime?</h2>
          <p className="mt-2.5 text-sm leading-relaxed text-(--muted) sm:text-base">Deploy Vigil in your infrastructure today or explore the live cluster demonstration.</p><DemoLinks />
        </section>
      </main>
      <footer className="border-t border-(--line) bg-[#0b101a]"><div className={`${wrap} flex flex-wrap items-center justify-center gap-2 py-4 text-xs sm:min-h-20 sm:justify-start`}>
        <a className="inline-flex items-center gap-1.5 font-semibold" href="#accueil"><span className="grid size-5 place-items-center rounded bg-blue-500 text-[11px] text-white">V</span>Vigil</a><span className="text-(--muted)">— Intelligent Telemetry Platform</span>
        <nav aria-label="Footer" className="flex w-full justify-center gap-4 text-slate-300 max-sm:[&_a]:py-1 sm:ml-auto sm:w-auto"><a href={repo}>GitHub</a><a href={docs}>Docs</a><Link href="/dashboard">Dashboard</Link></nav>
        <small className="font-mono text-[11px] sm:ml-2 sm:border-l sm:border-(--line) sm:pl-4">Built by Toky-Andry</small>
      </div></footer>
    </div>
  );
}
