import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

type Props = { title: string; current?: ReactNode; children: ReactNode; icon?: LucideIcon; footer?: ReactNode };

export function ChartCard({ title, current, children, icon: Icon, footer }: Props) {
  return (
    <section className="min-w-0 rounded-lg border border-border bg-surface p-3 sm:p-4">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-semibold">
          {Icon && <Icon size={16} className="shrink-0 text-primary" aria-hidden="true" />}
          {title}
        </h2>
        {current && <span className="font-mono text-lg font-semibold tabular-nums">{current}</span>}
      </header>
      <div className="h-44 min-w-0 sm:h-52">{children}</div>
      {footer && <div className="mt-3 flex flex-wrap justify-between gap-2 border-t border-border/60 pt-3 text-xs text-muted">{footer}</div>}
    </section>
  );
}
