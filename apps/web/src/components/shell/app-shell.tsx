"use client";

import { WorkspaceProvider } from "./workspace-switcher";

import { Suspense, type ReactNode } from "react";
import { AuthGate } from "@/components/auth/auth-gate";
import type { CurrentUser } from "@/lib/auth-api";
import { MobileNav } from "@/components/shell/mobile-nav";
import { Sidebar } from "@/components/shell/sidebar";
import { Topbar } from "@/components/shell/topbar";
import { NotificationProvider, useNotifications } from "./notification-center";

// Une seule requête d'incidents ouverts, partagée par la barre latérale et la barre du haut.
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <AuthGate>
      {(user) => (user ? <WorkspaceProvider>
        <NotificationProvider key={user.id} user={user.id}>
          <AuthenticatedShell user={user}>{children}</AuthenticatedShell>
        </NotificationProvider>
      </WorkspaceProvider> : children)}
    </AuthGate>
  );
}

function AuthenticatedShell({ children, user }: { children: ReactNode; user: CurrentUser }) {
  const { data } = useNotifications();

  return (
    <div className="flex min-h-screen">
      <Suspense fallback={null}>
        <Sidebar openCount={data?.open_count ?? 0} />
      </Suspense>
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar email={user.email} />
        <Suspense fallback={null}>
          <MobileNav />
        </Suspense>
        {children}
      </div>
    </div>
  );
}
