"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, CircleDot, Inbox, ListFilter, Search, Siren, TriangleAlert } from "lucide-react";
import { IncidentTable } from "@/components/alerts/incident-table";
import { SegmentedControl } from "@/components/segmented-control";
import { useIncidents } from "@/hooks/use-incidents";
import type { IncidentStatus } from "@/lib/incidents-api";

const OPTIONS: { value: IncidentStatus; label: string }[] = [
  { value: "all", label: "Toutes" },
  { value: "open", label: "Ouvertes" },
  { value: "resolved", label: "Résolues" },
];

function Stat({
  icon: Icon,
  label,
  value,
  tone,
}: {
  icon: typeof Siren;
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

export function IncidentsView() {
  const [status, setStatus] = useState<IncidentStatus>("all");
  const [search, setSearch] = useState("");
  const { incidents, error } = useIncidents(status, 200);
  const filtered = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("fr");
    if (!incidents || !query) return incidents;
    return incidents.filter((incident) =>
      [incident.server_name, incident.method, incident.metric, incident.message]
        .filter(Boolean)
        .some((value) => value!.toLocaleLowerCase("fr").includes(query)),
    );
  }, [incidents, search]);

  const counts = useMemo(() => {
    const list = incidents ?? [];
    return {
      total: list.length,
      open: list.filter((incident) => incident.status === "open").length,
      critical: list.filter((incident) => incident.severity === "critical").length,
      resolved: list.filter((incident) => incident.status === "resolved").length,
    };
  }, [incidents]);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-semibold">
            <span className="grid size-8 shrink-0 place-items-center rounded-md bg-primary/10 text-primary">
              <TriangleAlert size={18} aria-hidden="true" />
            </span>
            Incidents
          </h1>
          <p className="mt-1 text-sm text-muted">
            Historique des détections et de leur résolution sur vos serveurs.
          </p>
        </div>
        <SegmentedControl options={OPTIONS} value={status} onChange={setStatus} />
      </div>

      {incidents && (
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat icon={Siren} label="Incidents" value={counts.total} tone="text-primary" />
          <Stat icon={CircleDot} label="Ouverts" value={counts.open} tone="text-danger" />
          <Stat icon={TriangleAlert} label="Critiques" value={counts.critical} tone="text-danger" />
          <Stat icon={CheckCircle2} label="Résolus" value={counts.resolved} tone="text-success" />
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface p-3">
        <div className="relative min-w-0 flex-1 sm:max-w-md">
          <Search
            size={15}
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted"
          />
          <input
            id="incident-search"
            aria-label="Rechercher un serveur, une méthode ou un message"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Rechercher un serveur, une méthode, un message…"
            className="w-full rounded-md border border-border bg-bg py-2 pr-3 pl-9 text-sm outline-none placeholder:text-muted/70 focus:border-primary"
          />
        </div>
        <p className="ml-auto inline-flex items-center gap-1.5 font-mono text-[11px] text-muted">
          <ListFilter size={13} aria-hidden="true" />
          {filtered ? `${filtered.length} incident(s)` : "Chargement…"}
          <span className="text-muted/60">· 200 max</span>
        </p>
      </div>

      <div className="mt-3">
        {error && !incidents && <p className="text-sm text-danger">Erreur API : {error}</p>}
        {!incidents && !error && <p className="text-sm text-muted">Chargement des incidents…</p>}
        {filtered?.length === 0 && (
          <div className="flex flex-col items-center gap-2 rounded-lg border border-border bg-surface px-6 py-10 text-center">
            <span className="grid size-10 place-items-center rounded-lg bg-bg text-muted">
              <Inbox size={18} aria-hidden="true" />
            </span>
            <p className="text-sm font-medium">Aucun incident à afficher</p>
            <p className="text-xs text-muted">
              {search ? "Aucun incident ne correspond à cette recherche." : "Aucun incident pour ce filtre."}
            </p>
          </div>
        )}
        {filtered && filtered.length > 0 && <IncidentTable incidents={filtered} />}
      </div>
    </>
  );
}
