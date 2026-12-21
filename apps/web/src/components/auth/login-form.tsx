"use client";

import { createContext, Suspense, type FormEvent, type ReactNode, useContext, useEffect, useState } from "react";
import { ArrowRight, CircleAlert, Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { selectWorkspace } from "@/lib/workspace-selection";
import { useInvitationHash } from "@/lib/invitation-hash";
import { InvalidCredentialsError, login, register } from "@/lib/auth-api";
import { API_URL } from "@/lib/api";
import { fetchApiHealth } from "@/lib/settings-api";
import { duringStartup } from "@/lib/startup";

type ServiceState = "checking" | "ready" | "unavailable";
const Service = createContext<{state: ServiceState; retry: () => void}>({ state: "checking", retry() {} });

export function AccountService({ children }: {children: ReactNode}) {
  const [state, setState] = useState<ServiceState>("checking");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    void duringStartup(async signal => {
      if (!await fetchApiHealth(signal)) throw new Error("Service indisponible");
    }, controller.signal).then(() => {
      if (!controller.signal.aborted) setState("ready");
    }).catch(() => {
      if (!controller.signal.aborted) setState("unavailable");
    });
    return () => controller.abort();
  }, [attempt]);
  function retry() {
    setState("checking");
    setAttempt(n => n + 1);
  }
  return <Service.Provider value={{state, retry}}>{children}</Service.Provider>;
}

export function LoginApiStatus() {
  const { state } = useContext(Service);
  const status = state === "unavailable"
    ? { label: "API indisponible", dot: "bg-red-400" }
    : state === "ready" ? { label: "API opérationnelle", dot: "bg-green-400" }
           : { label: "Connexion…", dot: "bg-blue-400 motion-safe:animate-pulse" };

  return (
    <a href={API_URL + "/health"} title="Consulter l’état de l’API"
      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded border border-[#263244] bg-[#111827] px-2 py-1 text-[11px] hover:border-slate-500 sm:text-xs">
      <span aria-hidden="true" className={`size-1.5 rounded-full ${status.dot}`} />{status.label}
    </a>
  );
}

const inputStyle = "h-10 w-full rounded-md border border-[#2b3546] bg-[#0b0f19] px-3 font-mono text-base text-slate-100 placeholder:text-slate-500 focus-visible:border-blue-400 focus-visible:outline-2 focus-visible:outline-blue-400/40 aria-invalid:border-red-500 sm:text-sm";

function AccountDeletedNotice() {
  const searchParams = useSearchParams();
  return searchParams.get("account") === "deleted"
    ? <p role="status" className="rounded-md border border-success/40 bg-success/10 px-3 py-2.5 text-success">Votre compte a été supprimé.</p>
    : null;
}

export function LoginForm({ signup = false }: { signup?: boolean }) {
  const { state, retry } = useContext(Service);
  const invitation = useInvitationHash();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState<{ invalidCredentials: boolean; message: string } | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || state !== "ready") return;
    setPending(true);
    setError(null);
    try {
      const result = signup ? await register(email, password) : { user: await login(email, password) };
      selectWorkspace(null);
      if (!result.user.emailVerified) {
        const notice = "verificationDelivery" in result ? "?mail=" + result.verificationDelivery : "";
        window.location.replace("/verify-email" + notice + invitation);
      } else {
        window.location.replace(invitation ? "/invite" + invitation : "/dashboard");
      }
    } catch (cause: unknown) {
      const invalidCredentials = cause instanceof InvalidCredentialsError;
      setError({
        invalidCredentials,
        message: invalidCredentials ? cause.message : "Impossible de contacter le service de connexion. Réessayez dans un instant.",
      });
      setPending(false);
    }
  }

  const invalid = error?.invalidCredentials || undefined;
  return (
    <form className="mt-6 space-y-4" onSubmit={submit}>
      {!signup && <Suspense fallback={null}><AccountDeletedNotice /></Suspense>}
      {error && (
        <div role="alert" id="login-error" className="flex gap-2.5 rounded-md border border-red-500/50 bg-red-500/10 px-3 py-2.5">
          <CircleAlert aria-hidden="true" size={16} className="mt-0.5 shrink-0 text-red-400" />
          <div>
            <p className="text-sm font-semibold text-red-400">{signup ? "Inscription impossible" : invalid ? "Identifiants incorrects" : "Connexion indisponible"}</p>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-300">{error.message}</p>
          </div>
        </div>
      )}
      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <label htmlFor="vigil-email" className="text-sm text-slate-300">Adresse e-mail</label>
          <span className="font-mono text-[11px] text-slate-400">Compte local</span>
        </div>
        <input id="vigil-email" name="email" type="email" autoComplete="username" required maxLength={254}
          value={email} onChange={event => { setEmail(event.target.value); setError(null); }}
          aria-invalid={invalid} aria-describedby={invalid ? "login-error" : undefined}
          className={inputStyle} />
      </div>
      <div>
        <label htmlFor="vigil-password" className="mb-1.5 block text-sm text-slate-300">Mot de passe</label>
        <div className="relative">
          <input id="vigil-password" name="password" type={visible ? "text" : "password"} autoComplete={signup ? "new-password" : "current-password"} minLength={signup ? 12 : undefined} required maxLength={256}
            value={password} onChange={event => { setPassword(event.target.value); setError(null); }}
            aria-invalid={invalid} aria-describedby={invalid ? "login-error" : undefined}
            className={`${inputStyle} pr-11`} />
          <button type="button" aria-label={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"}
            onClick={() => setVisible(value => !value)} aria-controls="vigil-password"
            className="absolute inset-y-0 right-0 grid w-10 place-items-center rounded-md text-slate-400 hover:text-white focus-visible:outline-blue-400">
            {visible ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        </div>
      </div>
      {signup && <p className="text-xs text-slate-400">Mot de passe de 12 à 256 caractères.</p>}
      {!signup && (
        <p className="text-right text-xs">
          <Link href="/forgot-password" className="text-blue-400 hover:underline">Mot de passe oublié ?</Link>
        </p>
      )}
      {state !== "ready" && <div role="status" className="rounded-lg border border-blue-300/20 bg-blue-400/5 p-3 text-xs leading-relaxed text-slate-300">
        {state === "checking" ? "Connexion en cours. Le démarrage peut prendre une minute. Vous pouvez déjà explorer la démo."
          : <>Le service ne répond pas. <button type="button" className="font-semibold text-blue-300 underline" onClick={retry}>Réessayer</button></>}
      </div>}
      <button type="submit" disabled={pending || state !== "ready"}
        className="flex h-10 w-full items-center justify-center gap-2 rounded-md bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-500 focus-visible:outline-blue-400 disabled:cursor-wait disabled:opacity-65">
        {pending ? "En cours…" : signup ? "Créer mon compte" : "Se connecter"}<ArrowRight size={16} aria-hidden="true" />
      </button>
      <Link href="/demo" prefetch={false} className="flex min-h-10 items-center justify-center gap-2 rounded-md border border-blue-300/30 text-sm font-medium text-blue-200 hover:bg-blue-400/10">
        Essayer la démo sans compte <ArrowRight size={15} aria-hidden />
      </Link>
      <p className="text-center text-xs text-slate-400">{signup ? "Déjà inscrit ? " : "Nouveau sur Vigil ? "}
        <Link className="font-semibold text-blue-400 hover:underline" href={(signup ? "/login" : "/register") + invitation}>{signup ? "Se connecter" : "Créer un compte"}</Link>
      </p>
    </form>
  );
}
