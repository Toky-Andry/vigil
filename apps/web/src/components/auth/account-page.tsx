import Link from "next/link";
import { Eye } from "lucide-react";
import { LoginApiStatus, LoginForm } from "@/components/auth/login-form";
import { GoogleAction } from "@/components/auth/google-action";
import { version } from "../../../package.json";

const repository = "https://github.com/Toky-Andry/vigil";

export function AccountPage({ signup = false }: { signup?: boolean }) {
  return (
    <div className="flex min-h-dvh flex-col bg-[#0b0f19] bg-[radial-gradient(#253044_0.8px,transparent_0.8px)] bg-size-[24px_24px] text-sm text-slate-100">
      <header className="flex min-h-14 items-center justify-between gap-3 border-b border-[#222b3a] px-4 sm:px-6">
        <Link href="/" aria-label="Vigil, accueil" className="inline-flex items-center gap-2 font-semibold">
          <span className="grid size-7 place-items-center rounded-md border border-[#263244] bg-[#111827] text-blue-400"><Eye size={16} /></span>
          <span>Vigil <span className="font-normal text-slate-400">Telemetry</span></span>
        </Link>
        <div className="flex items-center gap-3">
          <LoginApiStatus />
          <span className="hidden border-l border-slate-700 pl-3 font-mono text-xs text-slate-400 sm:block">v{version}</span>
        </div>
      </header>

      <main className="flex flex-1 flex-col items-center justify-center px-4 py-8 sm:py-12">
        <section aria-labelledby="login-title" className="w-full max-w-[26rem] rounded-lg border border-[#263244] bg-[#111827] p-5 sm:p-8">
          <div className="text-center">
            <span className="mx-auto grid size-11 place-items-center rounded-lg border border-[#263244] bg-[#0b0f19] text-blue-400"><Eye size={23} /></span>
            <h1 id="login-title" className="mt-4 text-xl font-semibold tracking-tight">{signup ? "Créer un compte" : "Connexion"}</h1>
            <p lang="en" className="mt-1 font-mono text-xs text-slate-400">“Know before it breaks.”</p>
          </div>
          <LoginForm signup={signup} />
          <GoogleAction mode="signin" />
          <p className="mt-6 border-t border-[#263244] pt-4 text-center text-xs leading-relaxed text-slate-400">
            {signup ? "Confirmez votre adresse e-mail pour ouvrir votre espace personnel." : "Votre session reste active pendant sept jours."}
          </p>
        </section>
        <nav aria-label="Liens de connexion" className="mt-4 flex items-center justify-center gap-4 font-mono text-xs text-slate-400">
          <Link href="/" className="py-1 hover:text-white">Accueil</Link>
          <span aria-hidden="true">·</span>
          <a href={repository + "#premier-démarrage"} className="py-1 hover:text-white">Guide d’accès</a>
        </nav>
      </main>

      <footer className="flex items-center justify-between gap-3 border-t border-[#222b3a] bg-[#0b0f19] px-4 py-3 font-mono text-[11px] text-slate-400 sm:px-6">
        <span>Vigil / supervision de serveurs</span>
        <a href={repository} className="hover:text-white">GitHub</a>
      </footer>
    </div>
  );
}
