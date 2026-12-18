import Link from "next/link";
import { LockKeyhole, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { VigilLogo } from "@/components/icons/vigil-logo";

export const primary = "flex w-full min-h-11 items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-bg hover:brightness-110 disabled:opacity-60";

export function AccessCard({ title, label, icon: Icon, done, problem, loading, children, footer }: {
  title: string; label: string; icon: LucideIcon; done?: boolean; problem?: boolean;
  loading?: boolean; children: ReactNode; footer?: ReactNode;
}) {
  return (
    <main className="grid min-h-dvh place-items-center bg-bg bg-[radial-gradient(ellipse_at_top,#192943,transparent_65%)] px-4 py-8 text-sm text-text">
      <section aria-labelledby="access-title" className="w-full min-w-0 max-w-md overflow-hidden rounded-2xl border border-white/15 bg-[#151b28] shadow-2xl shadow-black/30">
        <header className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <Link href="/" className="inline-flex font-semibold text-primary"><VigilLogo size={22} /></Link>
          <span className="inline-flex items-center gap-2 font-mono text-[10px] tracking-widest text-muted uppercase">
            <LockKeyhole size={13} aria-hidden /> {label}
          </span>
        </header>
        <div className="px-5 pt-7 pb-8 text-center sm:px-9">
          <div aria-hidden className={`relative mb-5 grid h-20 place-items-center ${done ? "text-emerald-300" : problem ? "text-danger" : "text-primary"}`}>
            <svg viewBox="0 0 360 80" className="absolute h-full w-full" fill="none" stroke="currentColor">
              <path opacity=".24" strokeDasharray="2 5" d="M0 16H360M0 40H360M0 64H360"/>
              <path opacity=".7" strokeWidth="1.5" strokeLinejoin="round" d="M18 40H56L62 33L71 52L81 18L90 46L96 40H264L271 34L277 47L286 24L295 53L303 40H342"/>
              <circle cx="18" cy="40" r="2" fill="currentColor"/><circle cx="342" cy="40" r="2" fill="currentColor"/>
            </svg>
            <span className="relative grid size-16 place-items-center rounded-full bg-[#192438] ring-1 ring-current/40 outline-8 outline-current/5">
              <Icon size={31} strokeWidth={1.6} className={loading ? "motion-safe:animate-spin" : ""} />
            </span>
          </div>
          <h1 id="access-title" aria-live="polite" className="text-2xl font-semibold tracking-tight">{title}</h1>
          <div className="mt-3 space-y-5 leading-relaxed text-muted wrap-anywhere">
            {children}
          </div>
        </div>
        {footer}
      </section>
    </main>
  );
}
