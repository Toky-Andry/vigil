"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { fetchGoogleStatus, startGoogle } from "@/lib/auth-api";
import { useInvitationHash } from "@/lib/invitation-hash";
import { selectWorkspace } from "@/lib/workspace-selection";

const messages = new Map([
  ["account_exists", "Cette adresse est déjà utilisée dans Vigil. Connectez-vous avec votre compte, puis associez Google dans Settings → Mon compte."],
  ["cancelled", "La connexion Google a été annulée."],
  ["email_mismatch", "Choisissez un compte Google dont l’adresse correspond à l’adresse vérifiée de votre compte Vigil."],
  ["expired", "Cette demande de connexion a expiré. Réessayez depuis Vigil."],
  ["failed", "Google n’a pas pu confirmer cette connexion. Réessayez."],
  ["link_conflict", "Un compte Google est déjà associé à cette adresse ou à ce compte Vigil."],
]);

const button = "inline-flex min-h-11 items-center justify-center rounded-md border px-4 py-2 text-sm font-semibold disabled:opacity-60";

function subscribeToLocation(notify: () => void) {
  window.addEventListener("popstate", notify);
  return () => window.removeEventListener("popstate", notify);
}

export function GoogleAction({ mode }: { mode: "signin" | "link" }) {
  const invitation = useInvitationHash();
  const result = useSyncExternalStore(subscribeToLocation, () => new URLSearchParams(location.search).get("google"), () => null);
  const [status, setStatus] = useState<{ enabled: boolean; linked: boolean } | null>(null);
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);
  const linking = mode === "link";
  const message = error ?? messages.get(result ?? "");

  useEffect(() => {
    const controller = new AbortController();
    void fetchGoogleStatus(controller.signal).then(status => {
      if (!controller.signal.aborted) setStatus(status);
    }).catch(() => {});
    return () => controller.abort();
  }, []);

  async function begin() {
    setPending(true);
    setError(undefined);
    try {
      const url = await startGoogle(mode, !linking && invitation ? invitation.slice(1) : undefined);
      if (!linking) selectWorkspace(null);
      window.location.assign(url);
    } catch {
      setError("Impossible de démarrer la connexion Google. Réessayez.");
      setPending(false);
    }
  }

  if (!status?.enabled && !message) return null;

  if (linking) return (
    <section className="mt-6 rounded-lg border border-border bg-surface p-4">
      <h2 className="text-lg font-semibold">Mon compte</h2>
      {message && <p role="alert" className="mt-2 text-sm text-danger">{message}</p>}
      {status?.linked ? <p className="mt-2 text-sm text-success">Compte Google associé.</p> : status?.enabled && (
        <button type="button" className={`${button} mt-3 border-border hover:border-primary`} disabled={pending} onClick={() => void begin()}>
          {pending ? "Redirection…" : "Associer mon compte Google"}
        </button>
      )}
    </section>
  );

  return (
    <div className="mt-4 space-y-3">
      {message && <p role="alert" className="text-sm text-red-400">{message}</p>}
      {status?.enabled && (
        <button type="button" className={`${button} w-full border-slate-300 bg-white text-slate-900 hover:bg-slate-100`} disabled={pending} onClick={() => void begin()}>
          {pending ? "Redirection…" : "Continuer avec Google"}
        </button>
      )}
    </div>
  );
}
