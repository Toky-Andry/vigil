"use client";

import Link from "next/link";
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ArrowUpRight, Bell, BellOff, CheckCheck, CircleCheck, CircleAlert, Settings2, X } from "lucide-react";
import { useLiveCount } from "@/hooks/use-live-count";
import { usePolling, FALLBACK_POLL_MS } from "@/hooks/use-polling";
import { fetchDashboard } from "@/lib/api";
import { formatDateTime, formatRelative } from "@/lib/format";
import { METHOD_LABELS } from "@/lib/incident-labels";
import type { Incident } from "@/lib/incidents-api";

export type Feed = { workspace: string; open_count: number; critical_count: number; items: Incident[] };
async function loadFeed(signal: AbortSignal): Promise<Feed> {
  const response = await fetchDashboard("/api/v1/notifications", signal);
  if (!response.ok) throw new Error("Notifications indisponibles");
  return response.json();
}

const eventKey = (item: Incident) => item.id + (item.resolved_at ? ".resolved" : ".opened");
function readStored(key: string): string[] {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? "[]");
    if (Array.isArray(value)) return value.filter(id => typeof id === "string").slice(-100);
  } catch {}
  return [];
}

function useFeed(user: string) {
  const live = useLiveCount("incident");
  const { data, error } = usePolling(loadFeed, FALLBACK_POLL_MS, live);
  const key = data ? "vigil.read." + user + "." + data.workspace : "";
  const [read, setRead] = useState<string[]>([]);
  // Restore the workspace's read state before painting the badge.
  useLayoutEffect(() => {
    if (!key) return;
    function sync() { setRead(readStored(key)); }
    sync();
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [key]);
  function mark(items: Incident[]) {
    if (!key) return;
    const next = [...new Set([...read, ...readStored(key), ...items.map(eventKey)])].slice(-100);
    setRead(next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch {}
  }
  const unread = (item: Incident) => !read.includes(eventKey(item));
  return { data, error, mark, unread, count: data?.items.filter(unread).length ?? 0 };
}

const FeedContext = createContext<ReturnType<typeof useFeed> | null>(null);

export function NotificationProvider({ user, children }: { user: string; children: ReactNode }) {
  const feed = useFeed(user);
  return <FeedContext.Provider value={feed}>{children}</FeedContext.Provider>;
}

export function useNotifications() {
  const feed = useContext(FeedContext);
  if (!feed) throw new Error("NotificationProvider absent");
  return feed;
}

export function ActivityList({ limit = 20, onlyUnread = false, onSelect }: {
  limit?: number; onlyUnread?: boolean; onSelect?: () => void;
}) {
  const { data, error, mark, unread } = useNotifications();
  const items = data?.items.filter(item => !onlyUnread || unread(item)).slice(0, limit);
  return <>
    {error && <p role="alert" className="p-4 text-xs text-warning">{data ? "Actualisation interrompue." : "Notifications indisponibles."}</p>}
    {!data && !error && <p role="status" className="p-4 text-xs text-muted">Chargement…</p>}
    {items?.length === 0 && <div className="grid justify-items-center gap-2 px-4 py-8 text-xs text-muted">
      <BellOff size={19} aria-hidden />{onlyUnread ? "Tout est lu." : "Aucune activité récente."}
    </div>}
    <ul className="divide-y divide-white/8">
      {items?.map(item => {
        const resolved = Boolean(item.resolved_at);
        const time = item.resolved_at ?? item.detected_at;
        const Icon = resolved ? CircleCheck : CircleAlert;
        const color = resolved ? "text-emerald-300" : item.severity === "critical" ? "text-danger" : item.severity === "warning" ? "text-warning" : "text-primary";
        return <li key={eventKey(item)}>
          <Link prefetch={false} href={`/incidents/${item.id}`} onClick={() => { mark([item]); onSelect?.(); }}
            className="flex items-start gap-3 px-4 py-3 hover:bg-white/5 focus-visible:outline-offset-[-3px]">
            <Icon size={16} aria-hidden className={`mt-0.5 shrink-0 ${color}`} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="truncate text-sm font-semibold">{item.server_name}</span>
                {unread(item) && <span className="size-1.5 shrink-0 rounded-full bg-primary"><span className="sr-only">Non lu</span></span>}
                <time className="ml-auto shrink-0 text-[11px] text-muted" dateTime={time} title={formatDateTime(Date.parse(time))}>{formatRelative(time)}</time>
              </div>
              <p className="mt-1 text-xs"><span className={color}>{resolved ? "Résolu" : item.severity === "critical" ? "Critique" : item.severity === "warning" ? "Avertissement" : "Information"}</span>
                <span className="text-muted"> · {METHOD_LABELS[item.method]}</span></p>
              <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted wrap-anywhere">{resolved ? "Retour à la normale" : item.message || "Consulter l’incident"}</p>
            </div>
          </Link>
        </li>;
      })}
    </ul>
  </>;
}

export function NotificationCenter() {
  const { data, mark, count } = useNotifications();
  const [open, setOpen] = useState(false);
  const [onlyUnread, setOnlyUnread] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!open) return;
    function outside(event: PointerEvent) {
      const target = event.target as Node;
      if (!trigger.current?.contains(target) && !panel.current?.contains(target)) setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") { setOpen(false); trigger.current?.focus(); }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return <div className="sm:relative" onBlur={e => {
    if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
  }}>
    <button ref={trigger} type="button" aria-expanded={open} aria-controls={open ? "notification-panel" : undefined}
      aria-label={`Notifications, ${count} non lue${count === 1 ? "" : "s"}`}
      onClick={() => { setOnlyUnread(false); setOpen(!open); }}
      className="relative grid size-9 place-items-center rounded-lg text-muted hover:bg-surface aria-expanded:bg-surface aria-expanded:text-primary">
      <Bell size={18} aria-hidden />
      {count > 0 && <span className="absolute -top-0.5 -right-1 min-w-4 rounded-full bg-primary px-1 text-center font-mono text-[10px] font-semibold text-bg">{count}</span>}
    </button>
    {open && <section ref={panel} id="notification-panel" aria-label="Notifications"
      className="absolute inset-x-2 top-full z-30 mt-2 flex max-h-[calc(100dvh-8rem)] flex-col overflow-hidden rounded-xl border border-border bg-[#171d2a] text-sm shadow-2xl shadow-black/50 sm:right-0 sm:left-auto sm:w-[23rem]">
      <div className="flex items-center justify-between px-4 pt-3">
        <h2 className="font-semibold">Notifications</h2>
        <button aria-label="Fermer les notifications" className="rounded p-2 hover:bg-white/10" onClick={() => { setOpen(false); trigger.current?.focus(); }}><X size={16} /></button>
      </div>
      <div className="flex items-center gap-3 border-b border-white/10 px-4 text-xs">
        {["Toutes", "Non lues"].map((label, i) => <button key={label} aria-pressed={onlyUnread === Boolean(i)}
          className="min-h-10 border-b-2 border-transparent text-muted aria-pressed:border-primary aria-pressed:text-primary"
          onClick={() => setOnlyUnread(Boolean(i))}>{label}</button>)}
        <button disabled={!count} className="ml-auto flex items-center gap-1 text-primary disabled:opacity-50" onClick={() => mark(data?.items ?? [])}>
          <CheckCheck size={15} aria-hidden />Tout marquer comme lu
        </button>
      </div>
      <div className="min-h-0 overflow-y-auto overscroll-contain"><ActivityList onlyUnread={onlyUnread} onSelect={() => setOpen(false)} /></div>
      <div className="flex items-center justify-between border-t border-white/10 px-4 py-3 text-xs text-primary">
        <Link className="flex items-center gap-1" href="/incidents" onClick={() => setOpen(false)}>Historique <ArrowUpRight size={14} aria-hidden /></Link>
        <Link className="flex items-center gap-1" href="/settings#notifications" onClick={() => setOpen(false)}><Settings2 size={14} aria-hidden />Alertes e-mail</Link>
      </div>
    </section>}
  </div>;
}
