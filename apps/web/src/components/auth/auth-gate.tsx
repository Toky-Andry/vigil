"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { LoaderCircle, ArrowRight, RefreshCw } from "lucide-react";
import { duringStartup } from "@/lib/startup";
import { fetchCurrentUser, type CurrentUser } from "@/lib/auth-api";
import { API_URL } from "@/lib/api";
import { selectWorkspace } from "@/lib/workspace-selection";

// Only select a workspace from an incident link after checking this session's memberships.
async function selectIncidentWorkspace(signal: AbortSignal) {
  if (!/^\/incidents\/[a-f0-9-]{36}$/.test(location.pathname)) return;
  const target = new URLSearchParams(location.search).get("workspace");
  if (!target) return;
  const response = await fetch(API_URL + "/api/v1/workspaces", { credentials: "include", cache: "no-store", signal });
  if (!response.ok) throw new Error("Espaces indisponibles");
  const { spaces, personal } = await response.json();
  if (!signal.aborted && spaces.some((space: { id: string }) => space.id === target)) {
    selectWorkspace(personal === target ? null : target);
  }
}

type Session = CurrentUser | "checking" | "unavailable";
const SessionContext = createContext<{ session: Session; retry: () => void } | null>(null);

export function AuthGate({ children }: { children: (user: CurrentUser | null) => ReactNode }) {
  const router = useRouter();
  const [session, setSession] = useState<Session>("checking");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    duringStartup(async signal => {
      const current = await fetchCurrentUser(signal);
      if (current?.emailVerified) await selectIncidentWorkspace(signal);
      return current;
    }, controller.signal)
      .then(async (current) => {
        if (controller.signal.aborted) return;
        if (!current) router.replace("/login");
        else if (!current.emailVerified) router.replace("/verify-email");
        else {
          if (!controller.signal.aborted) setSession(current);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setSession("unavailable");
      });
    return () => controller.abort();
  }, [attempt, router]);

  function retry() {
    setSession("checking");
    setAttempt((value) => value + 1);
  }

  return (
    <SessionContext.Provider value={{ session, retry }}>
      {children(typeof session === "object" ? session : null)}
    </SessionContext.Provider>
  );
}

// Le segment de page reste rendu pendant le contrôle de session.
// Seul son contenu authentifié monte les composants qui interrogent l’API.
export function DashboardPage({ children }: { children: ReactNode }) {
  const context = useContext(SessionContext);
  if (!context) throw new Error("DashboardPage doit être rendu dans AuthGate.");
  const { session, retry } = context;

  if (session === "unavailable" || session === "checking") {
    const checking = session === "checking";
    return (
      <main className="grid min-h-dvh place-items-center p-5 text-sm">
        <section className="w-full max-w-sm rounded-xl border border-border bg-surface p-6">
          <p role="status" className="flex items-center gap-2 font-semibold">
            {checking && <LoaderCircle aria-hidden size={18} className="text-primary motion-safe:animate-spin" />}
            {checking ? "Connexion à Vigil…" : "Connexion temporairement indisponible"}
          </p>
          <p className="mt-3 leading-relaxed text-muted">{checking
            ? "Après une période d’inactivité, le service peut prendre une minute à démarrer. La connexion se poursuit automatiquement."
            : "La démo reste accessible sans compte, avec des données simulées."}</p>
          <div className="mt-5 flex flex-wrap items-center gap-4">
            <Link href="/demo" prefetch={false} className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-3 font-semibold text-bg">
              Essayer la démo <ArrowRight size={16} aria-hidden />
            </Link>
            {!checking && <button type="button" className="flex items-center gap-2 py-3 text-primary" onClick={retry}>
              <RefreshCw size={14} aria-hidden /> Réessayer
            </button>}
          </div>
        </section>
      </main>
    );
  }

  return <main className="w-full max-w-7xl p-4 sm:p-6">{children}</main>;
}
