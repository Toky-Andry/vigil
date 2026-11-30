"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Plus } from "lucide-react";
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
        <h1 className="text-2xl font-semibold">Serveurs</h1>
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
        {servers?.length === 0 && <p className="text-sm text-muted">Aucun serveur.</p>}
        {servers && servers.length > 0 && <ServerTable servers={servers} onChange={refresh} />}
      </div>
    </>
  );
}
