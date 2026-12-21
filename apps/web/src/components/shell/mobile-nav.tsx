"use client";

import { Menu, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { VigilLogo } from "@/components/icons/vigil-logo";
import { NAV_ITEMS, isActive } from "@/lib/nav-items";
import { useNotifications } from "./notification-center";
import { SidebarItem } from "./sidebar-item";
import { WorkspaceSwitcher } from "./workspace-switcher";

export function MobileNav() {
  const pathname = usePathname();
  const { data } = useNotifications();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    dialog.current?.close();
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const desktop = matchMedia("(min-width: 64rem)");
    const close = () => dialog.current?.close();
    desktop.addEventListener("change", close);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      desktop.removeEventListener("change", close);
      document.body.style.overflow = overflow;
    };
  }, [open]);

  return <div className="lg:hidden">
    <button type="button" aria-label="Ouvrir le menu" aria-expanded={open} aria-controls="mobile-nav"
      className="-ml-2 grid size-11 place-items-center rounded-lg hover:bg-surface"
      onClick={() => { dialog.current?.showModal(); setOpen(true); }}>
      <Menu size={22} aria-hidden />
    </button>
    <dialog id="mobile-nav" ref={dialog} aria-label="Menu principal"
      onClose={() => setOpen(false)}
      onClick={e => { if (e.target === e.currentTarget) dialog.current?.close(); }}
      className="fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-[min(84vw,21rem)] max-w-none overflow-y-auto overscroll-contain border-r border-border bg-[#141925] p-0 text-text shadow-2xl backdrop:bg-black/60 motion-safe:transition-transform motion-safe:duration-200 starting:-translate-x-full">
      <div className="min-h-full px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-6">
        <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3 pl-2">
          <VigilLogo size={24} className="font-semibold text-primary" />
          <button aria-label="Fermer le menu" className="grid size-11 place-items-center rounded-lg text-muted hover:bg-white/5"
            onClick={() => dialog.current?.close()}><X size={20} aria-hidden /></button>
        </div>
        <div className="[&>select]:mb-4 [&>select]:h-11 [&>select]:w-full [&>select]:max-w-none [&>select]:px-3"><WorkspaceSwitcher /></div>
        <nav aria-label="Navigation principale" className="space-y-1 [&>a]:min-h-12 [&>a]:rounded-lg"
          onClick={e => { if ((e.target as Element).closest("a")) dialog.current?.close(); }}>
          {NAV_ITEMS.filter(item => item.enabled).map(item =>
            <SidebarItem key={item.href} item={item} active={isActive(item.href, pathname)}
              badge={item.href === "/alerts" ? data?.open_count : 0} />)}
        </nav>
      </div>
    </dialog>
  </div>;
}
