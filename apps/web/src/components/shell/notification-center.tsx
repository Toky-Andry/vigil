"use client";

import Link from "next/link";
import { createContext, useContext, useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ArrowUpRight, Bell, BellOff, CircleCheck, CircleAlert, Settings2, X } from "lucide-react";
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
  const latestRead = useRef<string[]>([]);
  // Restore the workspace's read state before painting the badge.
  useLayoutEffect(() => {
    if (!key) return;
    function sync() {
      latestRead.current = readStored(key);
      setRead(latestRead.current);
    }
    sync();
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [key]);
  function mark(items: Incident[]) {
    if (!key) return;
    const next = [...new Set([...latestRead.current, ...readStored(key), ...items.map(eventKey)])].slice(-100);
    latestRead.current = next;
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

export function ActivityList({ limit = 20, excluded, onSelect }: {
  limit?: number; excluded?: Set<string> | null; onSelect?: () => void;
}) {
  const { data, error, mark, unread } = useNotifications();
  const items = data?.items.filter(item => !excluded?.has(eventKey(item))).slice(0, limit);
  return <>
    {error && <p role="alert" className="p-4 text-xs text-warning">{data ? "Actualisation interrompue." : "Notifications indisponibles."}</p>}
    {!data && !error && <p role="status" className="p-4 text-xs text-muted">Chargement…</p>}
    {items?.length === 0 && <div className="grid justify-items-center gap-2 px-4 py-8 text-xs text-muted">
      <BellOff size={19} aria-hidden />{excluded ? "Tout est lu." : "Aucune activité récente."}
    </div>}
    <ul className="divide-y divide-white/8">
      {items?.map(item => {
        const resolved = Boolean(item.resolved_at);
        const time = item.resolved_at ?? item.detected_at;
        const Icon = resolved ? CircleCheck : CircleAlert;
        const color = resolved ? "text-emerald-300" : item.severity === "critical" ? "text-danger" : item.severity === "warning" ? "text-warning" : "text-primary";
        return <li key={eventKey(item)} data-event={unread(item) ? eventKey(item) : undefined}>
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
  const { data, mark, count, unread } = useNotifications();
  const [open, setOpen] = useState(false);
  // Freeze the filter while reading so rows don't disappear under the pointer.
  const [excluded, setExcluded] = useState<Set<string> | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  const scrollArea = useRef<HTMLDivElement>(null);

  function closePanel() {
    const area = scrollArea.current;
    if (area && !document.hidden) {
      const bounds = area.getBoundingClientRect();
      const visibleKeys = new Set<string>();
      for (const row of area.querySelectorAll<HTMLElement>("[data-event]")) {
        const { top, bottom, height } = row.getBoundingClientRect();
        const visibleHeight = Math.min(bottom, bounds.bottom, window.innerHeight) - Math.max(top, bounds.top, 0);
        if (row.dataset.event && height > 0 && visibleHeight >= height * 0.6) {
          visibleKeys.add(row.dataset.event);
        }
      }
      const seen = data?.items.filter(item => visibleKeys.has(eventKey(item)));
      if (seen?.length) mark(seen);
    }
    setOpen(false);
  }

  const dismiss = useEffectEvent(closePanel);
  const readVisible = useEffectEvent((keys: Set<string>) => {
    const seen = data?.items.filter(item => unread(item) && keys.has(eventKey(item)));
    if (seen?.length) mark(seen);
  });

  useEffect(() => {
    if (!open || !panel.current || !data) return;
    const visible = new Set<string>();
    const flush = () => { if (!document.hidden) readVisible(visible); };
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const key = (entry.target as HTMLElement).dataset.event;
        if (!key) continue;
        if (entry.intersectionRatio >= 0.6) visible.add(key);
        else visible.delete(key);
      }
      flush();
    }, { root: scrollArea.current, threshold: 0.6 });
    panel.current.querySelectorAll("[data-event]").forEach(row => observer.observe(row));
    document.addEventListener("visibilitychange", flush);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", flush);
    };
  }, [open, data, excluded]);

  useEffect(() => {
    if (!open) return;
    function outside(event: PointerEvent) {
      const target = event.target as Node;
      if (!trigger.current?.contains(target) && !panel.current?.contains(target)) dismiss();
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") { dismiss(); trigger.current?.focus(); }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return <div className="sm:relative" onBlur={e => {
    if (open && e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) closePanel();
  }}>
    <button ref={trigger} type="button" aria-expanded={open} aria-controls={open ? "notification-panel" : undefined}
      aria-label={`Notifications, ${count} non lue${count === 1 ? "" : "s"}`}
      onClick={() => {
        if (open) closePanel();
        else { setExcluded(null); setOpen(true); }
      }}
      className="relative grid size-9 place-items-center rounded-lg text-muted hover:bg-surface aria-expanded:bg-surface aria-expanded:text-primary">
      <Bell size={18} aria-hidden />
      {count > 0 && <span className="absolute -top-0.5 -right-1 min-w-4 rounded-full bg-primary px-1 text-center font-mono text-[10px] font-semibold text-bg">{count}</span>}
    </button>
    {open && <section ref={panel} id="notification-panel" aria-label="Notifications"
      className="absolute inset-x-2 top-full z-30 mt-2 flex max-h-[calc(100dvh-8rem)] flex-col overflow-hidden rounded-xl border border-border bg-[#171d2a] text-sm shadow-2xl shadow-black/50 sm:right-0 sm:left-auto sm:w-[23rem]">
      <div className="flex items-center justify-between px-4 pt-3">
        <h2 className="font-semibold">Notifications</h2>
        <button aria-label="Fermer les notifications" className="rounded p-2 hover:bg-white/10" onClick={() => { closePanel(); trigger.current?.focus(); }}><X size={16} /></button>
      </div>
      <div className="flex items-center gap-3 border-b border-white/10 px-4 text-xs">
        {["Toutes", "Non lues"].map((label, i) => <button key={label} aria-pressed={Boolean(excluded) === Boolean(i)}
          className="min-h-10 border-b-2 border-transparent text-muted aria-pressed:border-primary aria-pressed:text-primary"
          onClick={() => setExcluded(i ? new Set(data?.items.filter(item => !unread(item)).map(eventKey)) : null)}>{label}</button>)}
      </div>
      <div ref={scrollArea} key={excluded ? "unread" : "all"} className="min-h-0 overflow-y-auto overscroll-contain"><ActivityList excluded={excluded} onSelect={closePanel} /></div>
      <div className="flex items-center justify-between border-t border-white/10 px-4 py-3 text-xs text-primary">
        <Link className="flex items-center gap-1" href="/incidents" onClick={closePanel}>Historique <ArrowUpRight size={14} aria-hidden /></Link>
        <Link className="flex items-center gap-1" href="/settings#notifications" onClick={closePanel}><Settings2 size={14} aria-hidden />Alertes e-mail</Link>
      </div>
    </section>}
  </div>;
}
