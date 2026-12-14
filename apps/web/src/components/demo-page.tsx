import Link from "next/link";
import { VigilLogo } from "@/components/icons/vigil-logo";
import { DemoScenario } from "@/components/demo-scenario";
import { DocumentLang } from "@/components/landing/document-lang";
import type { Locale } from "@/lib/landing-copy";

export function DemoPage({ locale }: { locale: Locale }) {
  const en = locale === "en";
  const home = en ? "/en" : "/";
  return (
    <main lang={locale} className="mx-auto max-w-6xl space-y-6 px-4 pb-10 sm:px-6">
      <DocumentLang lang={locale} />
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border py-4">
        <Link href={home} aria-label={en ? "Vigil home" : "Accueil Vigil"}><VigilLogo size={24} className="font-semibold text-primary" /></Link>
        <span className="font-mono text-xs text-warning">{en ? "Simulated data" : "Données simulées"}</span>
        <Link className="rounded border border-border px-3 py-2 text-xs text-primary" href={en ? "/demo" : "/en/demo"} hrefLang={en ? "fr" : "en"}>{en ? "FR" : "EN"}</Link>
      </header>
      <DemoScenario locale={locale} />
      <footer className="flex flex-wrap justify-between gap-4 border-t border-border pt-5 text-sm text-primary">
        <Link href={home + "#experience"} className="hover:underline">{en ? "Explore the 3D city" : "Explorer la ville 3D"}</Link>
        <a href="https://github.com/Toky-Andry/vigil" className="hover:underline">{en ? "View source on GitHub" : "Voir le code sur GitHub"}</a>
      </footer>
    </main>
  );
}
