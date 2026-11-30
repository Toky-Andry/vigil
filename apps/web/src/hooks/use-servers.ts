"use client";

import { useCallback, useReducer } from "react";
import { useLiveCount } from "@/hooks/use-live-count";
import { FALLBACK_POLL_MS, usePolling } from "@/hooks/use-polling";
import { fetchServers } from "@/lib/api";

export function useServers(includeRevoked = false) {
  const [revision, refresh] = useReducer((value: number) => value + 1, 0);
  const live = useLiveCount("metric", "incident");
  const fetcher = useCallback((signal: AbortSignal) => fetchServers(signal, includeRevoked), [includeRevoked]);
  const { data, error } = usePolling(fetcher, FALLBACK_POLL_MS, live + revision);
  return { servers: data, error, refresh };
}
