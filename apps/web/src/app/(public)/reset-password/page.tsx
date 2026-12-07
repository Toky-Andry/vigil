"use client";

import { Suspense, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Eye, EyeOff, ShieldCheck } from "lucide-react";
import { API_URL } from "@/lib/api";

function ResetForm() {
  const params = useSearchParams();
  const router = useRouter();
  const token = params.get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password !== confirm) {
      setError("Les mots de passe ne correspondent pas.");
      return;
    }
    setPending(true);
    setError(null);
    const response = await fetch(`${API_URL}/api/v1/auth/password/confirm`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ token, password }),
    });
    setPending(false);
    if (response.ok) {
      router.replace("/login");
    } else {
      setError("Lien invalide ou expiré.");
    }
  }

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-[#0b0f19] px-4 py-8 text-slate-100">
      <section className="w-full max-w-[26rem] rounded-lg border border-[#263244] bg-[#111827] p-5 sm:p-8">
        <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight">
          <ShieldCheck size={20} className="text-blue-400" aria-hidden="true" />
          Nouveau mot de passe
        </h1>
        <p className="mt-1 text-xs text-slate-400">Choisissez un mot de passe de 12 à 256 caractères.</p>
        <form className="mt-6 space-y-4" onSubmit={submit}>
          <div className="relative">
            <input type={visible ? "text" : "password"} required minLength={12} maxLength={256} value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Nouveau mot de passe"
              className="h-10 w-full rounded-md border border-[#2b3546] bg-[#0b0f19] px-3 pr-11 font-mono text-sm text-slate-100" />
            <button type="button" aria-label={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"}
              onClick={() => setVisible((value) => !value)}
              className="absolute inset-y-0 right-0 grid w-10 place-items-center rounded-md text-slate-400 hover:text-white">
              {visible ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
          <input type={visible ? "text" : "password"} required minLength={12} maxLength={256} value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            placeholder="Confirmer le mot de passe"
            className="h-10 w-full rounded-md border border-[#2b3546] bg-[#0b0f19] px-3 font-mono text-sm text-slate-100" />
          {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
          <button type="submit" disabled={pending || !token}
            className="flex h-10 w-full items-center justify-center rounded-md bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-65">
            {pending ? "En cours…" : "Réinitialiser"}
          </button>
        </form>
        <p className="mt-6 text-center text-xs text-slate-400">
          <Link href="/login" className="inline-flex items-center gap-1.5 font-semibold text-blue-400 hover:underline">
            <ArrowLeft size={13} aria-hidden="true" /> Retour à la connexion
          </Link>
        </p>
      </section>
    </main>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetForm />
    </Suspense>
  );
}