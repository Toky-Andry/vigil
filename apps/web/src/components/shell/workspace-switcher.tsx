"use client";

import { fetchDashboard } from "@/lib/api";
import { openWorkspace } from "@/lib/workspace-selection";
import { usePolling, FALLBACK_POLL_MS } from "@/hooks/use-polling";

import { createContext, useContext, type ReactNode } from "react";

type Spaces = { active: string; personal: string; spaces: { id: string; email: string; role: "owner" | "admin" | "viewer" }[] };

async function loadSpaces(signal: AbortSignal): Promise<Spaces> {
  const response = await fetchDashboard("/api/v1/workspaces", signal);
  if (!response.ok) throw new Error("Espaces indisponibles");
  return response.json();
}

const WorkspaceContext = createContext<Spaces | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { data } = usePolling(loadSpaces, FALLBACK_POLL_MS);
  return <WorkspaceContext.Provider value={data ?? null}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspaceAccess() {
  const data = useContext(WorkspaceContext);
  const role = data?.spaces.find(space => space.id === data.active)?.role;
  return { role, isOwner: role === "owner", canEdit: role === "owner" || role === "admin" };
}

export function WorkspaceSwitcher() {
  const data = useContext(WorkspaceContext);
  if (!data || data.spaces.length < 2) return null;
  return <select aria-label="Espace actif" value={data.active} onChange={e => openWorkspace(e.target.value)}
    className="min-w-0 max-w-32 truncate rounded border border-border bg-surface p-1 text-xs sm:max-w-52">
    {data.spaces.map(space => <option key={space.id} value={space.id}>
      {space.id === data.personal ? "Mon espace" : (space.role === "admin" ? "Administrateur" : "Observateur") + " · " + space.email}
    </option>)}
  </select>;
}
