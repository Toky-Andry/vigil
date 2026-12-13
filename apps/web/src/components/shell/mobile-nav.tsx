"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV_ITEMS, isActive } from "@/lib/nav-items";

export function MobileNav() {
  const pathname = usePathname();
  const items = NAV_ITEMS.filter((i) => i.enabled);
  return (
    <nav aria-label="Navigation principale" className="grid grid-cols-3 gap-1 border-b border-border p-2 text-xs sm:grid-cols-6 lg:hidden">
      {items.map((item) => {
        const active = isActive(item.href, pathname);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`flex min-h-11 flex-col items-center justify-center gap-1 rounded-md text-center min-[900px]:flex-row min-[900px]:gap-2 ${active ? "bg-primary/10 text-primary" : "text-muted hover:bg-surface"}`}
          >
            <item.icon size={16} aria-hidden="true" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
