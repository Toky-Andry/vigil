import Link from "next/link";
import { Activity, ArrowRight, ArrowUpRight, BellRing, BookOpen, Boxes, Cable, ChartNoAxesCombined, Database, Eye, FlaskConical, GitFork, ListChecks, Radio, Server, SlidersHorizontal, TriangleAlert } from "lucide-react";
import { TelemetryPreview } from "@/components/landing/telemetry-preview";
import styles from "@/components/landing/landing.module.css";

const repo = "https://github.com/Toky-Andry/vigil";
const features = [
  { icon: Radio, title: "Agent de collecte", body: "CPU, RAM, disque et trafic réseau sont relevés sur chaque serveur et transmis avec sa propre clé API." },
  { icon: Activity, title: "Tableau de bord en direct", body: "Suivez le dernier contact de chaque agent et parcourez l’historique de ses mesures." },
  { icon: ChartNoAxesCombined, title: "Détection adaptative", body: "EWMA suit le niveau habituel de chaque métrique. Isolation Forest analyse leurs combinaisons." },
  { icon: SlidersHorizontal, title: "Seuils configurables", body: "Choisissez le seuil, la durée du dépassement et la sévérité de chaque règle depuis le site." },
  { icon: ListChecks, title: "Historique des incidents", body: "Retrouvez le serveur concerné, l’heure de détection, la méthode et la résolution de chaque incident." },
  { icon: FlaskConical, title: "Expériences de détection", body: "Chronométrez une injection sur un serveur, puis comparez le rappel, la précision et le délai des méthodes." },
];
const steps = [
  { title: "Agent", icon: Server, body: "L’agent prélève les métriques du système environ toutes les dix secondes.", tech: "Node.js" },
  { title: "API", icon: Cable, body: "L’API vérifie la clé du serveur et enregistre les mesures horodatées dans PostgreSQL.", tech: "Fastify · PostgreSQL" },
  { title: "Détection", icon: Boxes, body: "Les seuils fixes et les modèles adaptatifs évaluent les mesures. Heartbeat surveille les interruptions.", tech: "EWMA · Isolation Forest" },
  { title: "Supervision", icon: BellRing, body: "L’ouverture et la résolution des incidents apparaissent dans le tableau de bord.", tech: "Next.js · WebSocket" },
];

function Brand() {
  return <a href="#accueil" className={styles.brand} aria-label="Vigil, haut de page"><span><Eye size={19} /></span>Vigil</a>;
}

export default function Home() {
  return (
    <div id="accueil" className={styles.page}>
      <header className={styles.header}><div className={styles.nav}>
        <Brand />
        <nav aria-label="Présentation de Vigil"><a href="#fonctionnalites">Fonctionnalités</a><a href="#architecture">Architecture</a><a href="#resultats">Résultats</a></nav>
        <div className={styles.actions}><a className={styles.headerDoc} href={repo + "#readme"}><BookOpen size={15} /> Docs</a><Link href="/dashboard" className={styles.primary}>Tableau de bord <ArrowRight size={15} /></Link></div>
      </div></header>
      <main>
        <section className={styles.hero}>
          <div className={styles.intro}>
            <p className={styles.pill}><i /> EWMA <span>+</span> Isolation Forest</p>
            <h1 lang="en">Know before it breaks.</h1>
            <p className={styles.lead}>Surveillez vos serveurs et repérez les anomalies à partir de leurs métriques.</p>
            <div className={styles.ctas}><a className={styles.primary} href="#demo">Explorer la démo <ArrowRight size={17} /></a><a className={styles.secondary} href={repo}><GitFork size={16} /> Voir sur GitHub</a></div>
          </div>
          <div className={styles.wrap}><TelemetryPreview /></div>
        </section>
        <section className={styles.section}><div className={styles.wrap}>
          <h2>Ce qu’un seuil fixe peut laisser passer</h2>
          <div className={styles.three}>
            <article className={styles.card}><TriangleAlert className={styles.red} /><h3>Dérive progressive</h3><p>Une charge peut s’écarter de son niveau habituel bien avant de franchir la limite configurée.</p></article>
            <article className={styles.card}><BellRing className={styles.amber} /><h3>Pointe passagère</h3><p>Une tâche planifiée peut provoquer un pic bref. La durée du dépassement aide à interpréter l’alerte.</p></article>
            <article className={styles.card}><Database /><h3>Signaux combinés</h3><p>Le CPU, la mémoire et le réseau peuvent évoluer ensemble alors que chacun reste sous son seuil.</p></article>
          </div>
        </div></section>
        <section id="fonctionnalites" className={styles.section}><div className={styles.wrap}>
          <p className={styles.eyebrow}>Fonctionnalités</p><h2>Les outils de supervision</h2>
          <div className={styles.three}>{features.map(({ title, body, icon: Icon }) => <article key={title} className={styles.card}><Icon /><h3>{title}</h3><p>{body}</p></article>)}</div>
        </div></section>
        <section id="architecture" className={styles.section}><div className={styles.wrap}>
          <p className={styles.eyebrow}>Architecture</p><h2>Le parcours d’une mesure</h2>
          <ol className={styles.steps}>{steps.map(({ title, body, tech, icon: Icon }) => <li key={title} className={styles.card}><Icon /><h3>{title}</h3><p>{body}</p><small>{tech}</small></li>)}</ol>
        </div></section>
        <section id="resultats" className={styles.section}><div className={styles.wrap}>
          <p className={styles.eyebrow}>Résultats expérimentaux</p><h2>Douze essais en simulation</h2>
          <p className={styles.description}>Trois répétitions par scénario sur des données synthétiques. Campagne du 30 novembre 2026.</p>
          <div className={styles.three}>
            <article className={styles.result}><h3>Détection des charges</h3><strong>9<span>/9</span></strong><p>Essais CPU, RAM et disque détectés par chacune des trois méthodes.</p></article>
            <article className={styles.result}><h3>Précision d’Isolation Forest</h3><strong>84<span> %</span></strong><p>21 ouvertures d’incident sur 25 attribuées à une injection.</p></article>
            <article className={styles.result}><h3>Délai moyen de Heartbeat</h3><strong>70<span> s</span></strong><p>Trois interruptions d’agent détectées au cours des trois essais.</p></article>
          </div>
          <a className={styles.textLink} href={repo + "/blob/main/services/anomaly/README.md"}>Consulter le protocole expérimental <ArrowUpRight size={15} /></a>
        </div></section>
        <section className={styles.bottom}><h2>Accédez à votre infrastructure</h2><Link className={styles.primary} href="/dashboard">Ouvrir le tableau de bord <ArrowRight size={16} /></Link></section>
      </main>
      <footer className={styles.footer}><div className={styles.nav}><Brand /><span>Supervision de serveurs</span><a href={repo}>GitHub <ArrowUpRight size={13} /></a></div></footer>
    </div>
  );
}
