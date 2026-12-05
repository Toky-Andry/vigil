"use client";

import { useSyncExternalStore } from "react";

function subscribe(notify: () => void) {
  window.addEventListener("hashchange", notify);
  return () => window.removeEventListener("hashchange", notify);
}

export function useUrlHash() {
  return useSyncExternalStore(subscribe, () => location.hash, () => "");
}

export function isInvitationHash(hash: string) {
  return /^#[A-Za-z0-9_-]{43}$/.test(hash);
}

export function useInvitationHash() {
  const hash = useUrlHash();
  return isInvitationHash(hash) ? hash : "";
}
