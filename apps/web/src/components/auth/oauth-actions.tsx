"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { fetchOAuthStatus, startOAuth, type OAuthProvider, type OAuthStatus } from "@/lib/auth-api";
import { useInvitationHash } from "@/lib/invitation-hash";
import { selectWorkspace } from "@/lib/workspace-selection";

const providers = [
  { key: "google", label: "Google", theme: "border-slate-300 bg-white text-slate-900 hover:bg-slate-100" },
  { key: "github", label: "GitHub", theme: "border-slate-600 bg-slate-900 text-white hover:bg-slate-800" },
] as const;
const button = "inline-flex min-h-11 items-center justify-center rounded-md border px-4 py-2 text-sm font-semibold disabled:opacity-60";

function callbackMessage(result: string | null, label: string) {
  switch (result) {
    case "account_exists": return `Cette adresse est déjà utilisée dans Vigil. Connectez-vous avec votre compte, puis associez ${label} dans Settings → Mon compte.`;
    case "cancelled": return `La connexion ${label} a été annulée.`;
    case "email_mismatch": return `Choisissez un compte ${label} qui fournit l’adresse vérifiée de votre compte Vigil.`;
    case "email_required": return `${label} n’a fourni aucune adresse utilisable. Inscrivez-vous avec votre adresse e-mail pour continuer.`;
    case "expired": return "Cette demande de connexion a expiré. Réessayez depuis Vigil.";
    case "failed": return `${label} n’a pas pu confirmer cette connexion. Réessayez.`;
    case "link_conflict": return `Un compte ${label} est déjà associé à cette adresse ou à ce compte Vigil.`;
  }
}

function subscribeToLocation(notify: () => void) {
  window.addEventListener("popstate", notify);
  return () => window.removeEventListener("popstate", notify);
}

export function OAuthActions({ mode }: { mode: "signin" | "link" }) {
  const invitation = useInvitationHash();
  const search = useSyncExternalStore(subscribeToLocation, () => location.search, () => "");
  const [statuses, setStatuses] = useState<Partial<Record<OAuthProvider, OAuthStatus>>>({});
  const [failure, setFailure] = useState<{ provider: OAuthProvider; text: string }>();
  const [pending, setPending] = useState<OAuthProvider>();
  const linking = mode === "link";

  useEffect(() => {
    const controller = new AbortController();
    for (const { key } of providers) {
      void fetchOAuthStatus(key, controller.signal).then(status => {
        if (!controller.signal.aborted) setStatuses(previous => ({ ...previous, [key]: status }));
      }).catch(() => {});
    }
    return () => controller.abort();
  }, []);

  async function begin(provider: OAuthProvider, label: string) {
    setPending(provider);
    setFailure(undefined);
    try {
      const url = await startOAuth(provider, mode, !linking && invitation ? invitation.slice(1) : undefined);
      if (!linking) selectWorkspace(null);
      window.location.assign(url);
    } catch {
      setFailure({ provider, text: `Impossible de démarrer la connexion ${label}. Réessayez.` });
      setPending(undefined);
    }
  }

  const query = new URLSearchParams(search);
  const actions = providers.flatMap(({ key, label, theme }) => {
    const status = statuses[key];
    const message = failure?.provider === key ? failure.text : callbackMessage(query.get(key), label);
    if (!status?.enabled && !message) return [];
    return [
      <div key={key} className="space-y-2">
        {message && <p role="alert" className="text-sm text-red-400">{message}</p>}
        {linking && status?.linked ? (
          <p className="text-sm text-success">Compte {label} associé.</p>
        ) : status?.enabled && (
          <button type="button" className={`${button} ${linking ? "border-border hover:border-primary" : "w-full " + theme}`}
            disabled={Boolean(pending)} onClick={() => void begin(key, label)}>
            {pending === key ? "Redirection…" : linking ? `Associer mon compte ${label}` : `Continuer avec ${label}`}
          </button>
        )}
      </div>,
    ];
  });

  if (!actions.length) return null;
  return linking ? (
    <section className="mt-6 rounded-lg border border-border bg-surface p-4">
      <h2 className="text-lg font-semibold">Mon compte</h2>
      <div className="mt-3 space-y-3">{actions}</div>
    </section>
  ) : <div className="mt-4 space-y-3">{actions}</div>;
}
