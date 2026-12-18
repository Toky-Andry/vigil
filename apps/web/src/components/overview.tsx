"use client";

import { useWorkspaceAccess } from "@/components/shell/workspace-switcher";

import Link from "next/link";
import { useState } from "react";
import { Activity, ArrowUpRight, CircleAlert, Plus, Radio, Server, ServerOff, WifiOff } from "lucide-react";
import { ActivityList } from "@/components/shell/notification-center";
import { ServerCard } from "@/components/server-card";
import { useServers } from "@/hooks/use-servers";
import type { ServerSummary } from "@/lib/api";

const filters = [
  { key: "all", label: "Serveurs", Icon: Server, color: "text-primary" },
  { key: "online", label: "En ligne", Icon: Radio, color: "text-success" },
  { key: "offline", label: "Hors ligne", Icon: WifiOff, color: "text-warning" },
  { key: "affected", label: "En incident", Icon: CircleAlert, color: "text-danger" },
] as const;

type Filter = typeof filters[number]["key"];

function matches(server: ServerSummary, filter: Filter) {
  if (filter === "all") return true;
  if (filter === "affected") return server.open_incidents > 0;
  return server.status === filter;
}

const severityRank = { critical: 0, warning: 1, info: 2 };

function priority(server: ServerSummary) {
  if (server.priority_incident) return severityRank[server.priority_incident.severity];
  return server.status === "offline" ? 3 : 4;
}

export function Overview() {
  const { canEdit } = useWorkspaceAccess();
  const { servers, error, refresh } = useServers();
  const [filter, setFilter] = useState<Filter>("all");
  const visible = servers?.filter(server => matches(server, filter))
    .sort((left, right) => priority(left) - priority(right));

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Vue d’ensemble</h1>
          {servers && servers.length > 0 && <p className="mt-1 text-xs text-muted">
            {servers.filter(s => s.status === "online").length} sur {servers.length} en ligne
            {" · "}{servers.some(s => s.open_incidents) ? "Incidents à examiner" : "Aucun incident ouvert"}
          </p>}
        </div>
        {canEdit && <Link href="/servers?add=1" className="inline-flex min-h-10 items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-semibold text-bg hover:brightness-110">
          <Plus size={16} aria-hidden="true" />
          Ajouter un serveur
        </Link>}
      </header>
      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-danger/40 bg-danger/10 p-3 text-sm">
          {servers ? "Actualisation interrompue. Les dernières données restent affichées." : "Impossible de charger les serveurs."}
          <button type="button" className="font-semibold underline underline-offset-4" onClick={refresh}>Réessayer</button>
        </div>
      )}
      {!servers && !error && <p role="status" className="text-sm text-muted">Chargement des serveurs…</p>}
      {servers?.length === 0 && (
        <section className="rounded-lg border border-border bg-surface p-5">
          <h2 className="flex items-center gap-2 font-semibold">
            <ServerOff size={18} className="text-muted" aria-hidden="true" />
            Aucun serveur à surveiller
          </h2>
          {canEdit && <p className="mt-2 text-sm text-muted">Ajoutez un serveur pour obtenir une clé d’agent et commencer la collecte.</p>}
        </section>
      )}
      {servers && servers.length > 0 && visible && (
        <>
          <div role="group" aria-label="Filtrer les serveurs" className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
            {filters.map(({ key, label, Icon, color }) => {
              const count = servers.filter(server => matches(server, key)).length;
              return (
                <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 bg-surface/55 px-3 py-4 text-left transition-colors hover:bg-surface aria-pressed:border-primary/75 aria-pressed:bg-primary/10 sm:px-4">
                  <span className="inline-flex items-center gap-2 text-xs text-muted">
                    <Icon size={16} className={count ? color : "text-muted"} aria-hidden="true" />
                    {label}
                  </span>
                  <span className={`font-mono text-2xl font-semibold ${count ? color : "text-muted"}`}>{count}</span>
                </button>
              );
            })}
          </div>
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(17rem,30%)]">
          <section className="min-w-0">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Parc de serveurs</h2>
            <Link href="/servers" className="inline-flex items-center gap-1 text-xs text-primary hover:underline">Tous les serveurs <ArrowUpRight size={14} aria-hidden /></Link>
          </div>
          {visible.length === 0 ? (
            <p role="status" className="text-sm text-muted">Aucun serveur pour ce filtre.{" "}
              <button type="button" onClick={() => setFilter("all")} className="text-primary underline">Tout afficher</button>
            </p>
          ) : (
            <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(min(100%,19rem),1fr))]">
              {visible.map(server => <ServerCard key={server.id} server={server} />)}
            </div>
          )}
          </section>
          <section className="min-w-0">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-semibold"><Activity size={15} className="text-primary" aria-hidden />Activité récente</h2>
              <Link href="/incidents" className="inline-flex items-center gap-1 text-xs text-primary hover:underline">Historique <ArrowUpRight size={14} aria-hidden /></Link>
            </div>
            <div className="overflow-hidden rounded-xl border border-border/70 bg-surface/50"><ActivityList limit={4} /></div>
          </section>
          </div>
        </>
      )}
    </div>
  );
}
