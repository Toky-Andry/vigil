"use client";

import { Radio, WifiOff } from "lucide-react";
import { useLiveStatus } from "@/hooks/use-live-status";

export function LiveIndicator() {
  const live = useLiveStatus();
  const Icon = live ? Radio : WifiOff;

  return (
    <span
      title={live ? "Flux temps réel connecté" : "Flux temps réel interrompu"}
      className="inline-flex items-center gap-1.5 font-mono text-[10px] tracking-[0.14em] uppercase text-muted"
    >
      <Icon
        size={12}
        strokeWidth={2.2}
        aria-hidden="true"
        className={live ? "text-success" : "text-muted/60"}
      />
      {live ? "En direct" : "Flux coupé"}
    </span>
  );
}
