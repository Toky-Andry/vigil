"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, LogOut, Settings2, UserRound } from "lucide-react";
import { selectWorkspace } from "@/lib/workspace-selection";
import { logout } from "@/lib/auth-api";

const ITEM =
  "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-text transition-colors hover:bg-bg";

export function AccountMenu({ email }: { email: string }) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const initial = email.trim().charAt(0).toUpperCase() || "V";

  useEffect(() => {
    if (!open) return;

    function onPointer(event: MouseEvent) {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setOpen(false);
      trigger.current?.focus();
    }

    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function signOut() {
    setPending(true);
    setFailed(false);
    try {
      await logout();
      selectWorkspace(null);
      window.location.replace("/login");
    } catch {
      setFailed(true);
      setPending(false);
    }
  }

  return (
    <div ref={container} className="relative border-l border-border pl-2 sm:pl-4">
      <button
        ref={trigger}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Compte de ${email}`}
        onClick={() => setOpen((value) => !value)}
        className="flex items-center gap-2 rounded-md py-1 pr-1.5 pl-1 transition-colors hover:bg-surface"
      >
        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary/12 font-mono text-[11px] font-semibold text-primary ring-1 ring-border">
          {initial}
        </span>
        <span className="hidden max-w-40 truncate text-xs text-muted sm:block">{email}</span>
        <ChevronDown
          size={13}
          aria-hidden="true"
          className={`text-muted transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Compte"
          className="absolute top-full right-0 z-30 mt-2 w-64 rounded-lg border border-border bg-surface p-1.5 shadow-2xl shadow-black/50"
        >
          <div className="border-b border-border px-2.5 pt-1 pb-2">
            <p className="font-mono text-[9.5px] tracking-[0.14em] text-muted uppercase">Connecté</p>
            <p className="mt-1 truncate text-xs text-text" title={email}>
              {email}
            </p>
          </div>

          <div className="mt-1 space-y-0.5">
            <Link role="menuitem" href="/settings#account" className={ITEM} onClick={() => setOpen(false)}>
              <UserRound size={15} className="text-muted" aria-hidden="true" />
              Mon compte
            </Link>
            <Link role="menuitem" href="/settings" className={ITEM} onClick={() => setOpen(false)}>
              <Settings2 size={15} className="text-muted" aria-hidden="true" />
              Paramètres
            </Link>
          </div>

          <div className="mt-1 border-t border-border pt-1">
            <button
              type="button"
              role="menuitem"
              disabled={pending}
              onClick={() => void signOut()}
              className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-danger transition-colors hover:bg-danger/10 disabled:opacity-50"
            >
              <LogOut size={15} aria-hidden="true" />
              {pending ? "Déconnexion…" : "Se déconnecter"}
            </button>
          </div>

          {failed && (
            <p role="alert" className="px-2.5 pt-1 pb-1 text-xs text-danger">
              Déconnexion impossible. Réessayez.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
