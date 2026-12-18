"use client";

import Link from "next/link";
import { ArrowRight, CircleAlert, Clock3, LoaderCircle, LockKeyhole, MailCheck, MailOpen, MonitorCheck, RefreshCw, ShieldCheck, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { VigilLogo } from "@/components/icons/vigil-logo";
import { confirmEmail, fetchCurrentUser, logout, resendVerification, type CurrentUser } from "@/lib/auth-api";
import { isInvitationHash, useUrlHash } from "@/lib/invitation-hash";
import { selectWorkspace } from "@/lib/workspace-selection";

type Account = CurrentUser | "loading" | "unavailable" | null;
type Notice = { kind: "success" | "error"; text: string };

const secondary = "inline-flex min-h-11 items-center justify-center gap-2 text-sm text-muted hover:text-text disabled:opacity-60";
const primary = "flex w-full min-h-11 items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-bg hover:brightness-110 disabled:opacity-60";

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

  const user = account && typeof account === "object" ? account : null;
  const done = user?.emailVerified;
  const seconds = user?.verification?.expiresInSeconds;
  const problem = account === "unavailable" || notice?.kind === "error";
  const Icon = done ? ShieldCheck : problem ? CircleAlert : account === "loading" ? LoaderCircle : token ? MailCheck : MailOpen;
  const title = done ? "Adresse e-mail confirmée" : account === "loading" ? "Vérification en cours"
    : account === "unavailable" ? "Connexion interrompue" : !user ? "Connectez-vous à Vigil"
    : token ? "Confirmez votre adresse" : "Consultez vos e-mails";

  return (
    <main className="grid min-h-dvh place-items-center bg-bg bg-[radial-gradient(ellipse_at_top,#192943,transparent_65%)] px-4 py-8 text-sm text-text">
      <section aria-labelledby="verify-title" className="w-full min-w-0 max-w-md overflow-hidden rounded-2xl border border-white/15 bg-[#151b28] shadow-2xl shadow-black/30">
        <header className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <Link href="/" className="inline-flex font-semibold text-primary"><VigilLogo size={22} /></Link>
          <span className="inline-flex items-center gap-2 font-mono text-[10px] tracking-widest text-muted uppercase">
            <LockKeyhole size={13} aria-hidden /> Sécurité du compte
          </span>
        </header>
        <div className="px-5 pt-7 pb-8 text-center sm:px-9">
          <div aria-hidden className={`relative mb-5 grid h-20 place-items-center ${done ? "text-emerald-300" : problem ? "text-danger" : "text-primary"}`}>
            <svg viewBox="0 0 360 80" className="absolute h-full w-full" fill="none" stroke="currentColor">
              <path opacity=".24" strokeDasharray="2 5" d="M0 16H360M0 40H360M0 64H360"/>
              <path opacity=".7" strokeWidth="1.5" strokeLinejoin="round" d="M18 40H56L62 33L71 52L81 18L90 46L96 40H264L271 34L277 47L286 24L295 53L303 40H342"/>
              <circle cx="18" cy="40" r="2" fill="currentColor"/><circle cx="342" cy="40" r="2" fill="currentColor"/>
            </svg>
            <span className="relative grid size-16 place-items-center rounded-full bg-[#192438] ring-1 ring-current/40 outline-8 outline-current/5">
              <Icon size={31} strokeWidth={1.6} className={account === "loading" ? "motion-safe:animate-spin" : ""} />
            </span>
          </div>
          <h1 id="verify-title" aria-live="polite" className="text-2xl font-semibold tracking-tight">{title}</h1>
          <div className="mt-3 space-y-5 leading-relaxed text-muted wrap-anywhere">
            {account === "unavailable" && <button className={primary} onClick={() => window.location.reload()}>Réessayer</button>}
            {account === null && <>
              <p>Connectez-vous, puis demandez un lien de confirmation dans ce navigateur.</p>
              <Link className={primary} href={"/login" + invitation}>Se connecter <ArrowRight size={16} aria-hidden /></Link>
            </>}
            {user && (done ? <>
              <p role="status">Votre compte est prêt. Vous pouvez maintenant {destination.startsWith("/invite") ? "reprendre votre invitation" : "accéder à votre espace Vigil"}.</p>
              <Link href={destination} className={primary}>{destination.startsWith("/invite") ? "Reprendre l’invitation" : "Ouvrir le tableau de bord"} <ArrowRight size={17} aria-hidden /></Link>
            </> : <>
              <p>{token ? "Validez l’adresse associée à votre compte Vigil." : user.verification?.inboxUrl ? "Consultez Mailpit pour cette adresse." : "Ouvrez le lien de confirmation envoyé à"}
                <strong className="mt-1 block font-semibold text-text">{user.email}</strong>
              </p>
              <div className="space-y-2 rounded-xl border border-white/10 bg-black/15 p-4 text-left text-xs">
                {seconds && <p className="flex items-center gap-3"><Clock3 className="shrink-0 text-primary" size={16} aria-hidden />Lien valable {seconds % 60 === 0 ? seconds / 60 + " min" : seconds + " s"} après l’envoi.</p>}
                <p className="flex items-center gap-3"><MonitorCheck className="shrink-0 text-primary" size={16} aria-hidden />Utilisez le navigateur de votre inscription.</p>
              </div>
              {notice && <p role={problem ? "alert" : "status"} className={problem ? "text-danger" : "text-emerald-300"}>{notice.text}</p>}
              {user.verification?.inboxUrl && <a className="block text-primary underline" href={user.verification.inboxUrl} target="_blank" rel="noreferrer">Ouvrir Mailpit</a>}
              {token && <button type="button" className={primary} disabled={pending} onClick={() => void perform("confirm")}><MailCheck size={17} aria-hidden />Confirmer mon adresse</button>}
              {!token && <p className="text-xs">Aucun message reçu ? Vérifiez aussi vos spams.</p>}
              <button type="button" className={token ? secondary : primary} disabled={pending} onClick={() => void perform("resend")}><RefreshCw size={15} aria-hidden />Renvoyer le lien</button>
            </>)}
          </div>
        </div>
        {user && !done && <footer className="border-t border-white/10 py-1 text-center">
          <button type="button" className={secondary} disabled={pending} onClick={() => void perform("logout")}><UserRound size={15} aria-hidden />Utiliser un autre compte</button>
        </footer>}
      </section>
    </main>
  );
}
