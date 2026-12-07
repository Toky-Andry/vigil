"use client";

import { useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { Copy, KeyRound } from "lucide-react";
import { createServer, type CreatedServer } from "@/lib/api";

const INPUT = "mt-1.5 w-full rounded-md border border-border bg-bg px-3 py-2 text-sm text-text focus:border-primary";
const BUTTON = "rounded-md border border-border px-4 py-2 text-sm hover:border-primary disabled:opacity-50";

export function AddServerForm({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [created, setCreated] = useState<CreatedServer | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [copyStatus, setCopyStatus] = useState("");
  const request = useRef<AbortController | null>(null);
  const keyInput = useRef<HTMLInputElement>(null);

  // Next peut garder la page en mémoire lors d’une navigation.
  useLayoutEffect(() => {
    function clear() {
      request.current?.abort();
      setCreated(null);
      setPending(false);
      setCopyStatus("");
    }
    window.addEventListener("pagehide", clear);
    return () => {
      window.removeEventListener("pagehide", clear);
      clear();
    };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (request.current) return;
    const form = new FormData(event.currentTarget);
    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    setError("");
    try {
      const server = await createServer({
        name: String(form.get("name")).trim(),
        ip: String(form.get("ip")).trim() || null,
        os: String(form.get("os")).trim() || null,
      }, controller.signal);
      if (!controller.signal.aborted) {
        setCreated(server);
        onCreated();
      }
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Création impossible.");
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setPending(false);
    }
  }

  async function copyKey() {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(created.api_key);
      setCopyStatus("Clé copiée.");
    } catch {
      keyInput.current?.select();
      setCopyStatus("Copiez la clé sélectionnée.");
    }
  }

  if (created) {
    return (
      <section className="mt-5 rounded-lg border border-primary/50 bg-surface p-5">
        <h2 className="flex items-center gap-2 font-semibold">
          <KeyRound size={17} className="text-primary" aria-hidden="true" />
          Clé API de {created.name}
        </h2>
        <p className="mt-2 text-sm text-muted">
          Copiez cette clé maintenant dans <code>VIGIL_API_KEY</code> du fichier <code>apps/agent/.env</code> de la machine à surveiller.
          Elle s’affiche une seule fois.
        </p>
        <input ref={keyInput} aria-label="Clé API de l’agent" value={created.api_key} readOnly autoComplete="off"
          spellCheck={false} onFocus={(event) => event.target.select()} className={`${INPUT} font-mono`} />
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button type="button" className={`${BUTTON} inline-flex items-center gap-2`} onClick={copyKey}>
            <Copy size={15} aria-hidden="true" />
            Copier la clé
          </button>
          <button type="button" className={BUTTON} onClick={onClose}>Terminé</button>
          <span role="status" className="text-sm text-muted">{copyStatus}</span>
        </div>
      </section>
    );
  }
  return (
    <form onSubmit={submit} className="mt-5 rounded-lg border border-border bg-surface p-5">
      <h2 className="font-semibold">Nouveau serveur</h2>
      <fieldset disabled={pending} className="mt-4 grid gap-4 sm:grid-cols-3">
        <label className="text-sm text-muted">Nom du serveur
          <input name="name" required className={INPUT} placeholder="pc-serveur" />
        </label>
        <label className="text-sm text-muted">Adresse IP (facultatif)
          <input name="ip" className={INPUT} placeholder="192.168.1.20" />
        </label>
        <label className="text-sm text-muted">Système (facultatif)
          <input name="os" className={INPUT} placeholder="Windows" />
        </label>
      </fieldset>
      {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
      <div className="mt-4 flex gap-3">
        <button disabled={pending} type="submit" className="rounded-md bg-primary-strong px-4 py-2 text-sm font-semibold text-bg disabled:opacity-50">
          {pending ? "Création…" : "Créer le serveur"}
        </button>
        <button disabled={pending} type="button" className={BUTTON} onClick={onClose}>Annuler</button>
      </div>
    </form>
  );
}
