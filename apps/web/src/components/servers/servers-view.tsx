"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Plus, Server, ServerOff } from "lucide-react";
import { AddServerForm } from "@/components/servers/add-server-form";
import { ServerTable } from "@/components/servers/server-table";
import { useServers } from "@/hooks/use-servers";

export function ServersView() {
  const { servers, error, refresh } = useServers(true);
  const search = useSearchParams();
  const [adding, setAdding] = useState(search.get("add") === "1");

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="flex items-center gap-2.5 text-2xl font-semibold">
          <span className="grid size-8 shrink-0 place-items-center rounded-md bg-primary/10 text-primary">
            <Server size={18} aria-hidden="true" />
          </span>
          Serveurs
        </h1>
        {!adding && (
          <button type="button" onClick={() => setAdding(true)}
            className="inline-flex items-center gap-2 rounded-md bg-primary-strong px-4 py-2 text-sm font-semibold text-bg">
            <Plus size={16} /> Ajouter un serveur
          </button>
        )}
      </div>
      {adding && <AddServerForm onClose={() => setAdding(false)} onCreated={refresh} />}
      <div className="mt-6">
        {error && <p role="alert" className="text-sm text-danger">Impossible de charger la liste des serveurs ({error}).</p>}
        {!servers && !error && <p className="text-sm text-muted">Chargement…</p>}
        {servers?.length === 0 && (
          <p className="inline-flex items-center gap-2 rounded-lg border border-border bg-surface px-4 py-3 text-sm text-muted">
            <ServerOff size={16} aria-hidden="true" />
            Aucun serveur. Ajoutez-en un pour commencer la supervision.
          </p>
        )}
        {servers && servers.length > 0 && <ServerTable servers={servers} onChange={refresh} />}
      </div>
    </>
  );
}
