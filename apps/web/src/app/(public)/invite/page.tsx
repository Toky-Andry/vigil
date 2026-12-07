"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { VigilLogo } from "@/components/icons/vigil-logo";
import { API_URL } from "@/lib/api";
import { useInvitationHash } from "@/lib/invitation-hash";
import { openWorkspace } from "@/lib/workspace-selection";

type InvitationState =
  | { status: "checking" | "anonymous" | "unverified" }
  | { status: "ready"; email: string }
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
        const result: InvitationState = res.ok
          ? { status: "ready", email: (await res.json()).account_email }
          : await readFailure(res);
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

  if (state.status === "checking") return <p>Vérification de l’invitation…</p>;
  if (state.status === "unverified") return <p>
    Confirmez votre adresse e-mail pour rejoindre cet espace.{" "}
    <Link className="font-semibold text-primary hover:underline" href={"/verify-email" + hash}>Vérifier mon e-mail</Link>
  </p>;
  if (state.status === "error") return <p role="alert" className="text-danger">{state.message}</p>;
  if (state.status === "ready") return <>
    <p className="text-muted">Vous acceptez l’invitation avec le compte <strong>{state.email}</strong>.</p>
    <button disabled={pending} onClick={accept} className="rounded-md bg-primary-strong px-3 py-2 font-semibold text-bg">Accepter l’invitation</button>
  </>;
  return <>
    {state.status === "wrong-account" && <p>
      {state.recipient
        ? <>Vous avez envoyé cette invitation à <strong>{state.recipient}</strong>.</>
        : <>Vous êtes connecté avec <strong>{state.email}</strong>. Cette invitation est destinée à un autre compte.</>}
    </p>}
    <p className="text-muted">Utilisez l’adresse e-mail invitée pour vous connecter ou créer un compte.</p>
    <div className="flex flex-wrap gap-4 text-primary">
      <Link href={"/login" + hash}>{state.status === "wrong-account" ? "Utiliser un autre compte" : "Se connecter"}</Link>
      <Link href={"/register" + hash}>Créer un compte</Link>
    </div>
  </>;
}

export default function InvitePage() {
  const hash = useInvitationHash();
  return <main className="grid min-h-dvh place-items-center bg-bg p-4 text-sm">
    <section className="w-full max-w-sm space-y-4 rounded-lg border border-border bg-surface p-6 wrap-anywhere">
      <Link href="/" className="inline-flex w-fit items-center text-sm font-semibold text-primary"><VigilLogo size={18} /></Link>
      <h1 className="text-xl font-semibold">Rejoindre un espace</h1>
      {hash ? <Invitation key={hash} hash={hash} />
        : <p>Lien d’invitation incomplet. Demandez un nouveau lien au propriétaire.</p>}
    </section>
  </main>;
}
