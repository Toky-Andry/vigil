"use client";

import { WorkspaceProvider } from "./workspace-switcher";

import { Suspense, type ReactNode } from "react";
import { AuthGate } from "@/components/auth/auth-gate";
import type { CurrentUser } from "@/lib/auth-api";
import { Sidebar } from "@/components/shell/sidebar";
import { Topbar } from "@/components/shell/topbar";
import { NotificationProvider } from "./notification-center";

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
  return (
    <div className="flex min-h-screen">
      <Suspense fallback={null}>
        <Sidebar />
      </Suspense>
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar email={user.email} />
        {children}
      </div>
    </div>
  );
}
