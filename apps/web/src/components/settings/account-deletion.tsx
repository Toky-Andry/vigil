"use client";

import { useEffect, useRef, useState } from "react";
import { confirmAccountDeletion, fetchAccountDeletionPreview, sendAccountDeletionLink, type AccountDeletionPreview } from "@/lib/auth-api";
import { useUrlHash } from "@/lib/invitation-hash";
import { selectWorkspace } from "@/lib/workspace-selection";

const actionButton = "inline-flex min-h-11 items-center rounded-md border px-3 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-60";
const neutralButton = `${actionButton} border-border hover:border-primary focus-visible:outline-primary`;
const dangerButton = `${actionButton} border-danger text-danger hover:bg-danger/10 focus-visible:outline-danger`;

const impactItems = [
  ["servers", "Serveurs"],
  ["incidents", "Incidents"],
  ["experiments", "Expériences"],
  ["rules", "Règles d’alerte"],
  ["members", "Membres de votre espace"],
  ["sharedWorkspaces", "Espaces partagés que vous quittez"],
] as const;

type Review = AccountDeletionPreview | "loading" | "unavailable" | "invalid";

function DeletionFlow({ link, onClose, onNewLink }: { link: string; onClose: () => void; onNewLink: () => void }) {
  const token = /^#delete=([A-Za-z0-9_-]{43})$/.exec(link)?.[1];
  const [review, setReview] = useState<Review>(link && !token ? "invalid" : "loading");
  const [attempt, setAttempt] = useState(0);
  const [pending, setPending] = useState(false);
  const [mailSent, setMailSent] = useState(false);
  const [error, setError] = useState("");
  const title = useRef<HTMLHeadingElement>(null);

  useEffect(() => { title.current?.focus(); }, []);

  useEffect(() => {
    if (link && !token) return;
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetchAccountDeletionPreview(controller.signal, token);
        if (controller.signal.aborted) return;
        if (response.status === 401) return window.location.replace("/login");
        const result = response.ok ? await response.json() as AccountDeletionPreview
          : token && response.status === 400 ? "invalid" : "unavailable";
        if (!controller.signal.aborted) setReview(result);
      } catch {
        if (!controller.signal.aborted) setReview("unavailable");
      }
    }
    void load();
    return () => controller.abort();
  }, [attempt, link, token]);

  async function submit() {
    if (pending || typeof review !== "object") return;
    setPending(true);
    setError("");
    try {
      const response = token ? await confirmAccountDeletion(token) : await sendAccountDeletionLink();
      if (response.status === 401) return window.location.replace("/login");
      if (response.status === 204) {
        if (token) {
          try { selectWorkspace(null); } catch { /* Le navigateur peut bloquer le stockage. */ }
          window.location.replace("/login?account=deleted");
        } else setMailSent(true);
      } else if (token && response.status === 400) {
        setReview("invalid");
      } else if (response.status === 429) {
        setError("Attendez une minute avant de demander un nouveau lien.");
      } else {
        setError(token ? "Impossible de supprimer le compte. Réessayez dans un instant."
          : "Impossible d’envoyer le lien par e-mail. Réessayez dans un instant.");
      }
    } catch {
      setError("Impossible de joindre Vigil. Réessayez dans un instant.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section aria-labelledby="account-deletion-title" className="space-y-3 text-sm">
      <h3 id="account-deletion-title" ref={title} tabIndex={-1} className="scroll-mt-6 text-base font-semibold">
        {link ? "Confirmer la suppression du compte" : "Supprimer mon compte"}
      </h3>
      {review === "loading" && <p role="status" className="text-muted">Chargement du récapitulatif…</p>}
      {review === "unavailable" && <p role="alert" className="text-danger">Impossible de charger le récapitulatif. Réessayez.</p>}
      {review === "invalid" && <p role="alert" className="text-danger">Ce lien est indisponible. Ouvrez le dernier lien reçu dans le navigateur où vous l’avez demandé ou demandez-en un nouveau.</p>}
      {typeof review === "object" && (token ? (
        <>
          <p className="max-w-prose text-muted wrap-anywhere">
            Le compte <strong className="text-text">{review.email}</strong> et son espace personnel, avec tout son historique, seront définitivement supprimés.
          </p>
          <dl className="grid max-w-2xl grid-cols-2 gap-x-4 gap-y-3 rounded-md border border-border bg-bg p-3 sm:grid-cols-3">
            {impactItems.map(([key, label]) => (
              <div key={key}>
                <dt className="text-muted">{label}</dt>
                <dd className="font-semibold tabular-nums">{review.impact[key]}</dd>
              </div>
            ))}
          </dl>
          <p className="text-muted">Les espaces des autres utilisateurs et leurs données seront conservés.</p>
        </>
      ) : (
        <>
          <p className="max-w-prose text-muted wrap-anywhere">
            Vigil envoie le lien à votre adresse vérifiée <strong className="text-text">{review.email}</strong>.
            Ouvrez-le dans ce navigateur dans les {review.expiresInMinutes} minutes suivant l’envoi.
          </p>
          {mailSent && <p role="status" className="text-success">Lien envoyé. Consultez votre boîte de réception.</p>}
        </>
      ))}
      {error && <p role="alert" className="text-danger">{error}</p>}
      <div className="flex flex-wrap items-center gap-3">
        {typeof review === "object" && (
          <button type="button" className={token ? dangerButton : neutralButton} disabled={pending} onClick={() => void submit()}>
            {token ? (pending ? "Suppression…" : "Supprimer définitivement")
              : (pending ? "Envoi…" : mailSent ? "Renvoyer le lien" : "Envoyer le lien")}
          </button>
        )}
        {review === "invalid" && <button type="button" className={neutralButton} onClick={onNewLink}>Demander un nouveau lien</button>}
        {review === "unavailable" && <button type="button" className={neutralButton} onClick={() => {
          setReview("loading");
          setAttempt(value => value + 1);
        }}>Réessayer</button>}
        <button type="button" className={neutralButton} disabled={pending} onClick={onClose}>Annuler</button>
        {typeof review === "object" && mailSent && review.inboxUrl && (
          <a href={review.inboxUrl} target="_blank" rel="noreferrer" className="font-semibold text-primary hover:underline">Ouvrir Mailpit</a>
        )}
      </div>
    </section>
  );
}

export function AccountDeletion() {
  const hash = useUrlHash();
  const link = hash.startsWith("#delete=") ? hash : "";
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);

  function clearLink() {
    if (!link) return;
    window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  }

  function close() {
    clearLink();
    setOpen(false);
    window.requestAnimationFrame(() => trigger.current?.focus());
  }

  function newLink() {
    setOpen(true);
    clearLink();
  }

  return (
    <div className="border-t border-border pt-3">
      {open || link ? <DeletionFlow key={link} link={link} onClose={close} onNewLink={newLink} /> : (
        <button ref={trigger} type="button" className={dangerButton} onClick={() => setOpen(true)}>Supprimer mon compte</button>
      )}
    </div>
  );
}
