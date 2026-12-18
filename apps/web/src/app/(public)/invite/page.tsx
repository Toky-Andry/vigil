"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, Check, CircleAlert, Eye, LoaderCircle, LogIn, Mail, MailCheck, ShieldCheck, UserRoundCheck, UserRoundPlus, UsersRound } from "lucide-react";
import { AccessCard, primary } from "@/components/auth/access-card";
import { API_URL } from "@/lib/api";
import { useInvitationHash } from "@/lib/invitation-hash";
import { openWorkspace } from "@/lib/workspace-selection";

type InvitationState =
  | { status: "checking" | "anonymous" | "unverified" }
  | { status: "ready"; email: string; role?: "viewer" | "admin" }
  | { status: "wrong-account"; email: string; recipient?: string }
  | { status: "error"; message: string };

async function requestInvitation(action: "check" | "accept", hash: string, signal?: AbortSignal) {
  return fetch(API_URL + "/api/v1/invitations/" + action, {
    method: "POST", credentials: "include", cache: "no-store", signal,
    headers: { "content-type": "application/json" }, body: JSON.stringify({ token: hash.slice(1) }),
  });
}

async function readFailure(res: Response): Promise<InvitationState> {
  if (res.status === 401) return { status: "anonymous" };
  const body = await res.json();
  switch (body.error) {
    case "email_verification_required":
      return { status: "unverified" };
    case "invitation_account_mismatch":
      return { status: "wrong-account", email: body.account_email, recipient: body.recipient_email };
    case "invitation_expired":
      return { status: "error", message: "Cette invitation a expiré. Demandez un nouveau lien au propriétaire." };
    case "invitation_unavailable":
    case "invalid_invitation":
      return { status: "error", message: "Ce lien est indisponible. Ouvrez le dernier lien envoyé ou demandez-en un nouveau au propriétaire." };
    default:
      return { status: "error", message: "Impossible de vérifier l’invitation. Rechargez la page pour réessayer." };
  }
}

function Invitation({ hash }: { hash: string }) {
  const [state, setState] = useState<InvitationState>({ status: "checking" });
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    async function check() {
      try {
        const res = await requestInvitation("check", hash, controller.signal);
        let result: InvitationState;
        if (res.ok) {
          const body = await res.json();
          result = { status: "ready", email: body.account_email, role: body.role };
        } else result = await readFailure(res);
        if (!controller.signal.aborted) setState(result);
      } catch {
        if (!controller.signal.aborted) setState({ status: "error", message: "Impossible de joindre Vigil. Rechargez la page pour réessayer." });
      }
    }
    void check();
    return () => controller.abort();
  }, [hash]);

  async function accept() {
    setPending(true);
    try {
      const res = await requestInvitation("accept", hash);
      if (res.ok) return openWorkspace((await res.json()).workspace_id);
      setState(await readFailure(res));
    } catch {
      setState({ status: "error", message: "Impossible de joindre Vigil. Rechargez la page pour réessayer." });
    } finally {
      setPending(false);
    }
  }

  const ready = state.status === "ready";
  const loading = state.status === "checking";
  const wrong = state.status === "wrong-account";
  const error = state.status === "error";
  const verify = state.status === "unverified";
  const title = ready ? "Rejoindre cet espace" : loading ? "Vérification de l’invitation"
    : wrong ? "Changer de compte" : error ? "Invitation indisponible"
    : verify ? "Confirmez votre adresse" : "Rejoindre un espace Vigil";
  const icon = ready ? UserRoundCheck : loading ? LoaderCircle : error || wrong ? CircleAlert : verify ? MailCheck : UsersRound;

  return <AccessCard label="Invitation" title={title} icon={icon} loading={loading} problem={wrong || error}>
    {error && <p role="alert">{state.message}</p>}
    {verify && <>
      <p>Confirmez votre adresse e-mail pour rejoindre cet espace.</p>
      <Link className={primary} href={"/verify-email" + hash}><MailCheck size={17} aria-hidden />Vérifier mon e-mail</Link>
    </>}
    {ready && <>
      <p>Vérifiez votre compte et votre rôle avant d’accepter l’invitation.</p>
      <div className="divide-y divide-white/10 rounded-xl border border-white/10 bg-black/15 px-4 text-left">
        <div className="flex items-center gap-3 py-3">
          <Mail className="shrink-0 text-primary" size={18} aria-hidden />
          <div><p className="text-xs">Compte invité</p><strong className="font-medium text-text">{state.email}</strong></div>
        </div>
        {state.role && <div className="flex items-center gap-3 py-3">
          {state.role === "admin" ? <ShieldCheck className="shrink-0 text-primary" size={18} aria-hidden /> : <Eye className="shrink-0 text-primary" size={18} aria-hidden />}
          <div><strong className="font-medium text-text">{state.role === "admin" ? "Administrateur" : "Observateur"}</strong>
            <p className="text-xs">{state.role === "admin" ? "Ajout de serveurs, révocation de clés, règles et essais." : "Accès en lecture seule."}</p>
          </div>
        </div>}
      </div>
      <button type="button" disabled={pending} onClick={accept} className={primary}>
        {pending ? <LoaderCircle className="motion-safe:animate-spin" size={17} aria-hidden /> : <Check size={18} aria-hidden />}
        {pending ? "Connexion à l’espace…" : "Accepter l’invitation"}
      </button>
    </>}
    {(wrong || state.status === "anonymous") && <>
      {wrong && <p role="alert" className="rounded-xl bg-danger/5 p-3 text-danger">
        {state.recipient
          ? <>Vous avez envoyé cette invitation à <strong>{state.recipient}</strong>.</>
          : <>Vous êtes connecté avec <strong>{state.email}</strong>. Cette invitation est destinée à un autre compte.</>}
      </p>}
      <p>Connectez-vous ou créez un compte avec l’adresse e-mail qui a reçu l’invitation.</p>
      <div className="space-y-3">
        <Link className={primary} href={"/login" + hash}><LogIn size={17} aria-hidden />{wrong ? "Utiliser un autre compte" : "Se connecter"}</Link>
        <Link className="flex min-h-11 items-center justify-center gap-2 rounded-lg border border-white/20 font-medium text-text hover:bg-white/5" href={"/register" + hash}>
          <UserRoundPlus size={17} aria-hidden />Créer un compte
        </Link>
      </div>
    </>}
    {error && <Link href="/" className={primary}><ArrowLeft size={17} aria-hidden />Retour à l’accueil</Link>}
  </AccessCard>;
}

export default function InvitePage() {
  const hash = useInvitationHash();
  return hash ? <Invitation key={hash} hash={hash} />
    : <AccessCard label="Invitation" title="Lien incomplet" icon={CircleAlert} problem>
        <p>Ouvrez le lien complet de l’e-mail ou demandez une nouvelle invitation au propriétaire.</p>
        <Link className={primary} href="/"><ArrowLeft size={17} aria-hidden />Retour à l’accueil</Link>
      </AccessCard>;
}
