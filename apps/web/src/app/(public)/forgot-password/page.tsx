"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { API_URL } from "@/lib/api";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    await fetch(`${API_URL}/api/v1/auth/password/request`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ email }),
    }).catch(() => undefined);
    setPending(false);
    setDone(true);
  }

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-[#0b0f19] px-4 py-8 text-slate-100">
      <section className="w-full max-w-[26rem] rounded-lg border border-[#263244] bg-[#111827] p-5 sm:p-8">
        <h1 className="text-xl font-semibold tracking-tight">Mot de passe oublié</h1>
        <p className="mt-1 text-xs text-slate-400">Saisissez votre adresse e-mail. Si un compte existe, un lien de réinitialisation sera envoyé.</p>
        {done ? (
          <p role="status" className="mt-6 text-sm text-slate-300">Si un compte correspond à cette adresse, un e-mail a été envoyé.</p>
        ) : (
          <form className="mt-6 space-y-4" onSubmit={submit}>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)}
              className="h-10 w-full rounded-md border border-[#2b3546] bg-[#0b0f19] px-3 font-mono text-sm text-slate-100" />
            <button type="submit" disabled={pending}
              className="flex h-10 w-full items-center justify-center rounded-md bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-65">
              {pending ? "En cours…" : "Envoyer le lien"}
            </button>
          </form>
        )}
        <p className="mt-6 text-center text-xs text-slate-400">
          <Link href="/login" className="font-semibold text-blue-400 hover:underline">Retour à la connexion</Link>
        </p>
      </section>
    </main>
  );
}