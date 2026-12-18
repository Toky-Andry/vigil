"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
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
    fetchCurrentUser(controller.signal)
      .then(async (current) => {
        if (controller.signal.aborted) return;
        if (!current) router.replace("/login");
        else if (!current.emailVerified) router.replace("/verify-email");
        else {
          await selectIncidentWorkspace(controller.signal);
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

  if (session === "unavailable") {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-sm">
        <p role="alert">Impossible de vérifier la session. Vérifiez que l’API Vigil est joignable.</p>
        <button type="button" className="rounded-md border border-border px-4 py-2" onClick={retry}>
          Réessayer
        </button>
      </main>
    );
  }
  if (session === "checking") {
    return (
      <main className="flex min-h-screen items-center justify-center p-6 text-sm text-muted">
        Vérification de votre session…
      </main>
    );
  }

  return <main className="w-full max-w-7xl p-4 sm:p-6">{children}</main>;
}
