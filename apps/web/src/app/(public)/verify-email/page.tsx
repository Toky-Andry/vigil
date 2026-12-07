"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { VigilLogo } from "@/components/icons/vigil-logo";
import { confirmEmail, fetchCurrentUser, logout, resendVerification, type CurrentUser } from "@/lib/auth-api";
import { isInvitationHash, useUrlHash } from "@/lib/invitation-hash";
import { selectWorkspace } from "@/lib/workspace-selection";

type Account = CurrentUser | "loading" | "unavailable" | null;
type Notice = { kind: "success" | "error"; text: string };

const primary = "inline-flex min-h-11 items-center justify-center rounded-md bg-primary-strong px-4 py-2 text-sm font-semibold text-bg hover:brightness-110 disabled:opacity-60";

export default function VerifyEmailPage() {
  const hash = useUrlHash();
  const invitation = isInvitationHash(hash) ? hash : "";
  const token = /^#confirm=([A-Za-z0-9_-]{43})$/.exec(hash)?.[1];
  const [account, setAccount] = useState<Account>("loading");
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [destination, setDestination] = useState("/dashboard");

  useEffect(() => {
    const controller = new AbortController();
    void fetchCurrentUser(controller.signal).then(user => {
      if (controller.signal.aborted) return;
      if (user) {
        let saved = invitation;
        try {
          const key = "vigil.verify.invite." + user.id;
          if (invitation) localStorage.setItem(key, invitation);
          saved = localStorage.getItem(key) ?? saved;
          if (user.emailVerified) localStorage.removeItem(key);
        } catch {
          // Le parcours direct reste utilisable si le navigateur désactive le stockage.
        }
        setDestination(isInvitationHash(saved) ? "/invite" + saved : "/dashboard");
      }
      const delivery = new URLSearchParams(location.search).get("mail");
      if (delivery === "sent") setNotice({ kind: "success", text: "Le lien de confirmation a été envoyé." });
      if (delivery === "unavailable") setNotice({ kind: "error", text: "L’e-mail n’a pas pu être envoyé. Demandez un nouveau lien." });
      setAccount(user);
    }).catch(() => {
      if (!controller.signal.aborted) setAccount("unavailable");
    });
    return () => controller.abort();
  }, [invitation]);

  async function perform(action: "confirm" | "resend" | "logout") {
    if (pending) return;
    setPending(true);
    setNotice(null);
    try {
      if (action === "logout") {
        await logout();
        selectWorkspace(null);
        window.location.replace("/login" + invitation);
        return;
      }
      const response = action === "confirm" && token ? await confirmEmail(token) : await resendVerification();
      if (response.status === 401) {
        setAccount(null);
        return;
      }
      if (response.ok && action === "confirm") {
        if (account && typeof account === "object") {
          try { localStorage.removeItem("vigil.verify.invite." + account.id); } catch {}
          setAccount({ ...account, emailVerified: true });
        }
        return;
      }
      if (response.ok) setNotice({ kind: "success", text: "Un nouveau lien a été envoyé. Ouvrez-le dans ce navigateur." });
      else if (response.status === 429) setNotice({ kind: "error", text: "Attendez une minute entre deux demandes." });
      else if (action === "confirm" && response.status === 400) {
        setNotice({ kind: "error", text: "Le lien a expiré, a déjà été utilisé ou a été demandé dans un autre navigateur. Demandez un nouveau lien ici." });
      } else setNotice({ kind: "error", text: "L’e-mail n’a pas pu être envoyé. Réessayez dans un instant." });
    } catch {
      setNotice({ kind: "error", text: "Impossible de joindre Vigil. Réessayez dans un instant." });
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-bg p-4 text-sm">
      <section aria-labelledby="verify-title" className="w-full max-w-sm space-y-4 rounded-lg border border-border bg-surface p-6 wrap-anywhere">
        <Link href="/" className="inline-flex w-fit items-center text-sm font-semibold text-primary"><VigilLogo size={20} /></Link>
        <h1 id="verify-title" className="text-xl font-semibold">Confirmer votre e-mail</h1>
        {account === "loading" && <p role="status" className="text-muted">Vérification de la session…</p>}
        {account === "unavailable" && <p role="alert">Impossible de joindre Vigil. Rechargez la page pour réessayer.</p>}
        {account === null && <>
          <p className="text-muted">Connectez-vous, puis demandez un lien de confirmation depuis ce navigateur.</p>
          <Link className={primary} href={"/login" + invitation}>Se connecter</Link>
        </>}
        {account && typeof account === "object" && (account.emailVerified ? <>
          <p role="status" className="text-success">Votre adresse e-mail est confirmée.</p>
          <Link href={destination} className={primary}>{destination.startsWith("/invite") ? "Reprendre l’invitation" : "Ouvrir le tableau de bord"}</Link>
        </> : <>
          {account.verification?.inboxUrl ? (
            <p className="text-muted">En local, le message pour <strong className="text-text">{account.email}</strong> arrive dans Mailpit, la boîte de test de Vigil.</p>
          ) : (
            <p className="text-muted">Consultez la boîte de réception de <strong className="text-text">{account.email}</strong>.</p>
          )}
          <p className="text-muted">Ouvrez le lien dans ce navigateur.{account.verification && ` Il est valable ${account.verification.expiresInSeconds} secondes après l’envoi.`}</p>
          {notice && <p role={notice.kind === "error" ? "alert" : "status"} className={notice.kind === "error" ? "text-danger" : "text-success"}>{notice.text}</p>}
          <div className="flex flex-wrap items-center gap-3">
            {token && <button type="button" className={primary} disabled={pending} onClick={() => void perform("confirm")}>Confirmer mon adresse</button>}
            <button type="button" className={token ? "min-h-11 text-primary hover:underline disabled:opacity-60" : primary} disabled={pending} onClick={() => void perform("resend")}>Renvoyer le lien</button>
            {account.verification?.inboxUrl && (
              <a href={account.verification.inboxUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline">Ouvrir Mailpit</a>
            )}
          </div>
          <button type="button" className="min-h-9 text-muted hover:text-text disabled:opacity-60" disabled={pending} onClick={() => void perform("logout")}>Utiliser un autre compte</button>
        </>)}
      </section>
    </main>
  );
}
