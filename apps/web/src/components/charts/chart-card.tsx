import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

type Props = { title: string; current: string; children: ReactNode; icon?: LucideIcon };

export function ChartCard({ title, current, children, icon: Icon }: Props) {
  return (
    <section className="rounded-lg border border-border bg-surface p-4">
      <header className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="flex items-center gap-2 font-semibold">
          {Icon && <Icon size={16} className="shrink-0 text-primary" aria-hidden="true" />}
          {title}
        </h2>
        <span className="font-mono text-sm text-muted">{current}</span>
      </header>
      <div className="h-56">{children}</div>
    </section>
  );
}
