"use client";

import { useState } from "react";
import { LogOut } from "lucide-react";
import { selectWorkspace } from "@/lib/workspace-selection";
import { logout } from "@/lib/auth-api";

export function AccountMenu({ email }: { email: string }) {
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function signOut() {
    setPending(true);
    setFailed(false);
    try {
      await logout();
      selectWorkspace(null);
      window.location.replace("/login");
    } catch {
      setFailed(true);
      setPending(false);
    }
  }

  return (
    <div className="relative flex items-center gap-2 border-l border-border pl-2 sm:pl-4">
      <span className="hidden max-w-40 truncate text-xs text-muted sm:inline" title={email}>{email}</span>
      <button
        type="button"
        onClick={signOut}
        disabled={pending}
        title="Se déconnecter"
        aria-label="Se déconnecter"
        className="rounded p-1.5 text-muted hover:bg-surface hover:text-text disabled:opacity-50"
      >
        <LogOut size={16} />
      </button>
      {failed && (
        <p role="alert" className="absolute right-0 top-full mt-2 w-56 rounded-md border border-danger bg-surface p-3 text-sm">
          Déconnexion impossible. Réessayez.
        </p>
      )}
    </div>
  );
}
