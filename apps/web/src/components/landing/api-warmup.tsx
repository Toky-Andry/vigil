"use client";

import { useEffect } from "react";
import { API_URL } from "@/lib/api";

export function ApiWarmup() {
  useEffect(() => {
    function wake() {
      if (document.hidden) return;
      document.removeEventListener("visibilitychange", wake);
      try {
        const last = Number(sessionStorage.getItem("vigil.warmup"));
        if (Date.now() - last < 300_000) return;
        sessionStorage.setItem("vigil.warmup", String(Date.now()));
      } catch { /* Storage can be disabled. */ }
      void fetch(API_URL + "/health", {
        credentials: "omit", cache: "no-store", signal: AbortSignal.timeout(90_000),
      }).catch(() => {});
    }
    document.addEventListener("visibilitychange", wake);
    wake();
    return () => document.removeEventListener("visibilitychange", wake);
  }, []);
  return null;
}
