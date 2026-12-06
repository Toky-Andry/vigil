import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Bell,
  Clock3,
  Eye,
  Layers,
  ScanEye,
  Send,
  Server,
  TriangleAlert,
} from "lucide-react";
import { landingCopy, type Locale } from "@/lib/landing-copy";
import { DocumentLang } from "./document-lang";
import { GlobeHero } from "./globe-hero";
import { TelemetryPreview } from "./telemetry-preview";
import styles from "./landing.module.css";

const repo = "https://github.com/Toky-Andry/vigil";
const docs = repo + "#readme";
const protocol = repo + "/blob/main/services/anomaly/README.md";

function GitHubMark() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 .7a11.5 11.5 0 0 0-3.64 22.4c.57.1.78-.25.78-.55v-2.14c-3.18.69-3.85-1.35-3.85-1.35-.52-1.32-1.27-1.67-1.27-1.67-1.04-.71.08-.7.08-.7 1.15.08 1.75 1.18 1.75 1.18 1.03 1.75 2.69 1.25 3.35.96.1-.74.4-1.25.73-1.54-2.54-.29-5.21-1.27-5.21-5.66 0-1.25.45-2.27 1.18-3.07-.12-.29-.51-1.45.11-3.03 0 0 .97-.31 3.16 1.18a10.9 10.9 0 0 1 5.76 0c2.2-1.49 3.16-1.18 3.16-1.18.62 1.58.23 2.74.11 3.03.74.8 1.18 1.82 1.18 3.07 0 4.4-2.68 5.37-5.24 5.65.41.36.78 1.07.78 2.16v3.11c0 .3.21.66.79.55A11.5 11.5 0 0 0 12 .7Z" />
    </svg>
  );
}

export function LandingPage({ locale }: { locale: Locale }) {
  const t = landingCopy[locale];
  const problemIcons = [TriangleAlert, Bell, Clock3];
  const methodIcons = [Server, Activity, ScanEye];
  const stepIcons = [Server, Send, Activity, Layers];

  return (
    <div id="accueil" className={styles.page} lang={t.htmlLang}>
      <DocumentLang lang={t.htmlLang} />
      <header className={styles.header}>
        <div className={`${styles.wrap} ${styles.headerInner}`}>
          <Link href={locale === "fr" ? "/" : "/en"} className={styles.brand}>
            <span className={styles.logo}>
              <Eye size={16} />
            </span>
            <span>Vigil</span>
            <small>v0.1</small>
          </Link>

          <nav className={styles.nav} aria-label={locale === "fr" ? "Navigation principale" : "Main navigation"}>
            <a href="#probleme">{t.nav.problem}</a>
            <a href="#demo">{t.nav.demo}</a>
            <a href="#methodes">{t.nav.methods}</a>
            <a href={locale === "fr" ? "/experience" : "/en/experience"}>{t.nav.experience}</a>
            <a href="#resultats">{t.nav.results}</a>
            <a href={docs}>{t.nav.docs}</a>
          </nav>

          <div className={styles.headerActions}>
            <div className={styles.lang} role="group" aria-label={t.header.language}>
              {/* Rechargement complet : évite de garder deux scènes WebGL en cache. */}
              <a
                href="/"
                aria-current={locale === "fr" ? "page" : undefined}
                className={locale === "fr" ? styles.langActive : undefined}
              >
                FR
              </a>
              <a
                href="/en"
                aria-current={locale === "en" ? "page" : undefined}
                className={locale === "en" ? styles.langActive : undefined}
              >
                EN
              </a>
            </div>
            <Link href="/login" className={styles.login}>
              {t.header.login}
            </Link>
            <Link href="/dashboard" className={styles.dashboard}>
              {t.header.dashboard}
              <ArrowRight size={13} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>

      <main>
        <section className={styles.hero}>
          <div className={styles.heroGrid} aria-hidden="true" />
          <div className={styles.heroGlow} aria-hidden="true" />
          <div className={styles.heroGlobe}>
            <GlobeHero label={t.hero.globeLabel} />
          </div>

          <div className={`${styles.wrap} ${styles.heroInner}`}>
            <div className={styles.heroCopy}>
              <p className={styles.badge}>
                <span className={styles.badgeDot} />
                {t.hero.badge}
              </p>
              <h1 className={styles.heroTitle}>
                {t.hero.title} <em>{t.hero.accent}</em>
              </h1>
              <p className={styles.heroSub}>{t.hero.subtitle}</p>

              <div className={styles.heroActions}>
                <Link href="/dashboard" className={styles.primary}>
                  {t.hero.primary}
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
                <a href="#demo" className={styles.secondary}>
                  {t.hero.secondary}
                </a>
                <a href={repo} className={styles.github} aria-label={t.hero.github}>
                  <GitHubMark />
                </a>
              </div>

              <ul className={styles.heroStats}>
                {t.hero.stats.map((stat) => (
                  <li key={stat.label}>
                    <strong>{stat.value}</strong>
                    <span>{stat.label}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section id="probleme" className={styles.section}>
          <div className={styles.wrap}>
            <div className={styles.sectionHead}>
              <p className={styles.eyebrow}>{t.problem.eyebrow}</p>
              <h2>{t.problem.title}</h2>
              <p>{t.problem.intro}</p>
            </div>
            <div className={styles.cards}>
              {t.problem.items.map((item, index) => {
                const Icon = problemIcons[index];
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
          </div>
        </section>

        <section id="demo" className={`${styles.section} ${styles.demoSection}`}>
          <div className={styles.wrap}>
            <div className={styles.sectionHead}>
              <p className={styles.eyebrow}>{t.demo.eyebrow}</p>
              <h2>{t.demo.title}</h2>
              <p>{t.demo.intro}</p>
            </div>
            <TelemetryPreview locale={locale} />
            <p className={styles.proofLink}>
              <a href={protocol}>
                {t.demo.protocol}
                <ArrowRight size={14} aria-hidden="true" />
              </a>
            </p>
          </div>
        </section>

        <section id="methodes" className={styles.section}>
          <div className={styles.wrap}>
            <div className={styles.sectionHead}>
              <p className={styles.eyebrow}>{t.methods.eyebrow}</p>
              <h2>{t.methods.title}</h2>
              <p>{t.methods.intro}</p>
            </div>
            <div className={styles.cards}>
              {t.methods.items.map((item, index) => {
                const Icon = methodIcons[index];
                return (
                  <article
                    className={`${styles.card} ${styles.methodCard}`}
                    data-method={["static", "ewma", "iforest"][index]}
                    key={item.name}
                  >
                    <div className={styles.methodTop}>
                      <span className={styles.iconBox}>
                        <Icon size={17} />
                      </span>
                      <small>{item.tag}</small>
                    </div>
                    <h3>{item.name}</h3>
                    <p>{item.body}</p>
                    <code>{item.signal}</code>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        <section className={styles.section}>
          <div className={styles.wrap}>
            <div className={styles.sectionHead}>
              <p className={styles.eyebrow}>{t.architecture.eyebrow}</p>
              <h2>{t.architecture.title}</h2>
              <p>{t.architecture.intro}</p>
            </div>
            <ol className={styles.steps}>
              {t.architecture.steps.map((step, index) => {
                const Icon = stepIcons[index];
                return (
                  <li key={step.title}>
                    <span className={styles.stepNumber} aria-hidden="true">
                      0{index + 1}
                    </span>
                    <div className={styles.stage}>
                      <span className={styles.stepIcon}>
                        <Icon size={14} />
                      </span>
                      <h3>{step.title}</h3>
                      <small>{step.stage}</small>
                    </div>
                    <p>{step.body}</p>
                    <code>{step.detail}</code>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>

        <section id="resultats" className={`${styles.section} ${styles.resultsSection}`}>
          <div className={styles.wrap}>
            <div className={styles.sectionHead}>
              <p className={styles.eyebrow}>{t.results.eyebrow}</p>
              <h2>{t.results.title}</h2>
              <p className={styles.resultsNote}>{t.results.note}</p>
            </div>

            <div className={styles.resultsPanel}>
              <div className={styles.resultsTableWrap}>
                <table className={styles.resultsTable}>
                  <caption className="sr-only">{t.results.title}</caption>
                  <thead>
                    <tr>
                      {t.results.columns.map((column) => (
                        <th key={column} scope="col">
                          {column}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {t.results.rows.map((row) => (
                      <tr key={row[0]} data-highlight={row[0] === "EWMA" ? "true" : undefined}>
                        {row.map((cell, index) =>
                          index === 0 ? (
                            <th key={cell} scope="row">
                              {cell}
                            </th>
                          ) : (
                            <td key={`${row[0]}-${index}`}>{cell}</td>
                          ),
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className={styles.resultsFoot}>
                <p>{t.results.footnote}</p>
                <a href={protocol}>
                  {t.results.link}
                  <ArrowRight size={13} aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>
        </section>

        <section className={styles.ctaBand}>
          <div className={styles.ctaGlow} aria-hidden="true" />
          <div className={`${styles.wrap} ${styles.ctaInner}`}>
            <h2>{t.cta.title}</h2>
            <p>{t.cta.body}</p>
            <div className={styles.heroActions}>
              <Link href="/register" className={styles.primary}>
                {t.cta.primary}
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
              <Link href="/dashboard" className={styles.secondary}>
                {t.cta.secondary}
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className={styles.footer}>
        <div className={`${styles.wrap} ${styles.footerInner}`}>
          <Link href={locale === "fr" ? "/" : "/en"} className={styles.brand}>
            <span className={styles.logo}>
              <Eye size={15} />
            </span>
            <span>Vigil</span>
          </Link>
          <p>{t.footer.tagline}</p>
          <nav aria-label={locale === "fr" ? "Pied de page" : "Footer"}>
            <a href={repo}>{t.footer.github}</a>
            <a href={docs}>{t.footer.docs}</a>
            <a href={protocol}>{t.footer.protocol}</a>
          </nav>
          <small>{t.footer.credit}</small>
        </div>
      </footer>
    </div>
  );
}
