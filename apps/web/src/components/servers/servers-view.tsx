"use client";

import { useWorkspaceAccess } from "@/components/shell/workspace-switcher";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Ban, Plus, Radio, Server, ServerOff, WifiOff } from "lucide-react";
import { AddServerForm } from "@/components/servers/add-server-form";
import { ServerTable } from "@/components/servers/server-table";
import { useServers } from "@/hooks/use-servers";

function Stat({
  icon: Icon,
  label,
  value,
  tone,
}: {
  icon: typeof Server;
  label: string;
  value: number;
  tone: string;
}) {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-border bg-surface px-4 py-3">
      <span className={`grid size-8 shrink-0 place-items-center rounded-md bg-bg ${tone}`}>
        <Icon size={16} aria-hidden="true" />
      </span>
      <div>
        <p className="font-mono text-lg leading-6 font-semibold">{value}</p>
        <p className="text-[10px] tracking-[0.12em] text-muted uppercase">{label}</p>
      </div>
    </div>
  );
}

export function ServersView() {
  const { canEdit } = useWorkspaceAccess();
  const { servers, error, refresh } = useServers(true);
  const search = useSearchParams();
  const [adding, setAdding] = useState(search.get("add") === "1");

  const online = servers?.filter((server) => server.status === "online").length ?? 0;
  const offline = servers?.filter((server) => server.status === "offline").length ?? 0;
  const revoked = servers?.filter((server) => server.status === "revoked").length ?? 0;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-semibold">
            <span className="grid size-8 shrink-0 place-items-center rounded-md bg-primary/10 text-primary">
              <Server size={18} aria-hidden="true" />
            </span>
            Serveurs
          </h1>
          <p className="mt-1 text-sm text-muted">
            Disponibilité, charge et dernière mesure de chaque machine supervisée.
          </p>
        </div>
        {canEdit && !adding && (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="inline-flex items-center gap-2 rounded-md bg-primary-strong px-4 py-2 text-sm font-semibold text-bg transition-opacity hover:opacity-90"
          >
            <Plus size={16} aria-hidden="true" /> Ajouter un serveur
          </button>
        )}
      </div>

      {servers && servers.length > 0 && (
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat icon={Server} label="Serveurs" value={servers.length} tone="text-primary" />
          <Stat icon={Radio} label="En ligne" value={online} tone="text-success" />
          <Stat icon={WifiOff} label="Hors ligne" value={offline} tone="text-danger" />
          <Stat icon={Ban} label="Révoqués" value={revoked} tone="text-muted" />
        </div>
      )}

      {canEdit && adding && <AddServerForm onClose={() => setAdding(false)} onCreated={refresh} />}

      <div className="mt-6">
        {error && (
          <p role="alert" className="text-sm text-danger">
            Impossible de charger la liste des serveurs ({error}).
          </p>
        )}
        {!servers && !error && <p className="text-sm text-muted">Chargement…</p>}
        {servers?.length === 0 && (
          <div className="flex flex-col items-center gap-2 rounded-lg border border-border bg-surface px-6 py-10 text-center">
            <span className="grid size-10 place-items-center rounded-lg bg-bg text-muted">
              <ServerOff size={18} aria-hidden="true" />
            </span>
            <p className="text-sm font-medium">Aucun serveur supervisé</p>
            {canEdit && <p className="text-xs text-muted">Ajoutez un serveur pour commencer la collecte des mesures.</p>}
          </div>
        )}
        {servers && servers.length > 0 && <ServerTable servers={servers} onChange={refresh} />}
      </div>
    </>
  );
}
