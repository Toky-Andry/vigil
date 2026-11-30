"use client";

import { useSyncExternalStore } from "react";

function subscribe(notify: () => void) {
  window.addEventListener("hashchange", notify);
  return () => window.removeEventListener("hashchange", notify);
}

export function useInvitationHash() {
  return useSyncExternalStore(subscribe, () => /^#[A-Za-z0-9_-]{43}$/.test(location.hash) ? location.hash : "", () => "");
}
