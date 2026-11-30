"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { Eye, EyeOff, LockKeyhole } from "lucide-react";
import { login } from "@/lib/auth-api";

export function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      await login(email, password);
      window.location.replace("/dashboard");
    } catch (cause: unknown) {
      if (cause instanceof TypeError) setError("Impossible de joindre l’API Vigil.");
      else setError(cause instanceof Error ? cause.message : "Connexion impossible.");
      setPending(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-bg p-6">
      <section className="w-full max-w-md rounded-xl border border-border bg-surface p-6 shadow-2xl shadow-black/20 sm:p-8">
        <Link href="/" aria-label="Vigil, accueil" className="inline-flex items-center gap-3">
          <span className="rounded-md bg-primary/10 p-2 text-primary"><Eye size={22} /></span>
          <div>
            <p className="font-semibold">Vigil</p>
            <p className="text-sm text-muted">Monitoring de serveurs</p>
          </div>
        </Link>
        <h1 className="mt-8 text-2xl font-semibold">Connexion</h1>
        <p className="mt-2 text-sm leading-6 text-muted">Connectez-vous pour consulter l’infrastructure et les réglages.</p>

        <form className="mt-6 space-y-4" onSubmit={submit}>
          <label className="block text-sm font-medium">
            Adresse e-mail
            <input
              required
              type="email"
              autoComplete="username"
              maxLength={254}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="mt-2 w-full rounded-md border border-border bg-bg px-3 py-2.5 text-sm outline-none focus:border-primary"
            />
          </label>
          <div className="text-sm font-medium">
            <label htmlFor="vigil-password">Mot de passe</label>
            <div className="relative mt-2">
              <input
                id="vigil-password"
                required
                type={visible ? "text" : "password"}
                maxLength={256}
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="w-full rounded-md border border-border bg-bg py-2.5 pl-3 pr-12 text-sm outline-none focus:border-primary"
              />
              <button
                type="button"
                aria-label={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                onClick={() => setVisible(!visible)}
                className="absolute inset-y-0 right-0 px-3 text-muted hover:text-text"
              >
                {visible ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>
          {error && <p role="alert" className="rounded-md border border-danger/30 bg-danger/5 p-3 text-sm text-danger">{error}</p>}
          <button
            type="submit"
            disabled={pending}
            className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-primary-strong px-4 py-2.5 text-sm font-semibold text-white disabled:cursor-wait disabled:opacity-60"
          >
            <LockKeyhole size={16} /> {pending ? "Connexion…" : "Se connecter"}
          </button>
        </form>
      </section>
    </main>
  );
}
