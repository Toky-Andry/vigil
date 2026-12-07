"use client";

import Link from "next/link";
import { Plus, ServerOff } from "lucide-react";
import { ServerCard } from "@/components/server-card";
import { useServers } from "@/hooks/use-servers";
import { API_URL } from "@/lib/api";

export function Overview() {
  const { servers, error } = useServers();

  if (error && !servers) {
    return (
      <div className="rounded-lg border border-danger/40 bg-danger/10 p-4 text-sm">
        API injoignable ({error}). Vérifie qu&apos;elle tourne sur {API_URL}.
      </div>
    );
  }
  if (!servers) return <p className="text-sm text-muted">Chargement…</p>;
  if (servers.length === 0) {
    return <section className="rounded-lg border border-border bg-surface p-5">
      <h2 className="flex items-center gap-2 font-semibold">
        <ServerOff size={18} className="text-muted" aria-hidden="true" />
        Aucun serveur à surveiller
      </h2>
      <Link href="/servers?add=1" className="mt-3 inline-flex items-center gap-2 rounded-md bg-primary-strong px-3 py-2 text-sm font-semibold text-bg">
        <Plus size={15} aria-hidden="true" />
        Ajouter mon premier serveur
      </Link>
    </section>;
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {servers.map((s) => (
        <ServerCard key={s.id} server={s} />
      ))}
    </div>
  );
}