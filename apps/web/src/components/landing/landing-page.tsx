import Link from "next/link";
import {
  Activity,
  ArrowRight,
  BookOpen,
  Layers,
  LogIn,
  Play,
  ScanEye,
  Send,
  Server,
} from "lucide-react";
import { VigilLogo } from "@/components/icons/vigil-logo";
import { GitHubIcon } from "@/components/icons/brand-icons";
import { landingCopy, type Locale } from "@/lib/landing-copy";
import { DocumentLang } from "./document-lang";
import { GlobeHero } from "./globe-hero";
import { LandingExperience } from "./landing-experience";
import styles from "./landing.module.css";

const repo = "https://github.com/Toky-Andry/vigil";
const docs = repo + "#readme";
const protocol = repo + "/blob/main/services/anomaly/README.md";

export function LandingPage({ locale }: { locale: Locale }) {
  const t = landingCopy[locale];
  const portfolio = process.env.VIGIL_PORTFOLIO === "true";
  const demo = locale === "fr" ? "/demo" : "/en/demo";
  const methodIcons = [Server, Activity, ScanEye];
  const stepIcons = [Server, Send, Activity, Layers];

  return (
    <div id="accueil" className={styles.page} lang={t.htmlLang}>
      <DocumentLang lang={t.htmlLang} />
      <header className={styles.header}>
        <div className={`${styles.wrap} ${styles.headerInner}`}>
          <Link href={locale === "fr" ? "/" : "/en"} className={styles.brand}>
            <VigilLogo size={24} className={styles.logo} />
          </Link>

          <nav className={styles.nav} aria-label={locale === "fr" ? "Navigation principale" : "Main navigation"}>
            <a href="#experience">{t.nav.experience}</a>
            <a href="#methodes">{t.nav.methods}</a>
            <a href="#resultats">{t.nav.results}</a>
            <a href={docs} className="inline-flex items-center gap-1.5">
              <BookOpen size={13} aria-hidden="true" />
              {t.nav.docs}
            </a>
          </nav>

          <div className={styles.headerActions}>
            <div className={styles.lang} role="group" aria-label={t.header.language}>
              {/* Rechargement complet : évite de garder deux scènes WebGL en cache. */}
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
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
            {!portfolio && <Link href="/login" className={`${styles.login} inline-flex items-center gap-1.5`}>
              <LogIn size={13} aria-hidden="true" />
              {t.header.login}
            </Link>}
            <Link href={portfolio ? demo : "/dashboard"} prefetch={false} className={styles.dashboard}>
              {portfolio ? t.hero.primary : t.header.dashboard}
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
              <h1 className={styles.heroTitle}>
                {t.hero.title} <em>{t.hero.accent}</em>
              </h1>
              <p className={styles.heroSub}>{t.hero.subtitle}</p>

              <div className={styles.heroActions}>
                <Link href={demo} prefetch={false} className={styles.primary}>
                  {t.hero.primary}
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
                <a href="#experience" className={styles.secondary}>
                  <Play size={13} aria-hidden="true" />
                  {t.hero.secondary}
                </a>
                <a href={repo} className={styles.github} aria-label={t.hero.github}>
                  <GitHubIcon size={15} />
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

        <LandingExperience locale={locale} />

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
            <p>{!portfolio ? t.cta.body : locale === "fr"
              ? "Simulez une surcharge, comparez les mesures et suivez le retour à la normale."
              : "Simulate an overload, compare metrics and follow the recovery."}</p>
            <div className={styles.heroActions}>
              <Link href={portfolio ? demo : "/register"} prefetch={false} className={styles.primary}>
                {portfolio ? t.hero.primary : t.cta.primary}
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
              {portfolio ? <a href={repo} className={styles.secondary}>GitHub</a> : <Link href="/dashboard" className={styles.secondary}>
                {t.cta.secondary}
              </Link>}
            </div>
          </div>
        </section>
      </main>

      <footer className={styles.footer}>
        <div className={`${styles.wrap} ${styles.footerInner}`}>
          <Link href={locale === "fr" ? "/" : "/en"} className={styles.brand}>
            <VigilLogo size={18} className={styles.logo} />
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
