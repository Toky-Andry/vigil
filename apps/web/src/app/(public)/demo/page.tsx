import Link from "next/link";
import { VigilLogo } from "@/components/icons/vigil-logo";
import { DemoScenario } from "@/components/demo-scenario";

export const metadata = {
  title: "Démo interactive · Vigil",
  description: "Suivez une surcharge CPU, sa détection et sa résolution sur un serveur simulé.",
};

export default function DemoPage() {
  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 pb-10 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border py-4">
        <Link href="/" aria-label="Accueil Vigil"><VigilLogo size={24} className="font-semibold text-primary" /></Link>
        <span className="rounded border border-warning/40 px-2 py-1 font-mono text-xs text-warning">Démo · Données simulées</span>
      </header>
      <DemoScenario />
      <footer className="flex flex-wrap justify-between gap-4 border-t border-border pt-5 text-sm text-primary">
        <Link href="/#experience" className="hover:underline">Explorer la ville 3D</Link>
        <a href="https://github.com/Toky-Andry/vigil" className="hover:underline">Voir le code sur GitHub</a>
      </footer>
    </main>
  );
}
