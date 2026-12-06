import type { ReactNode } from "react";
import { AppShell } from "@/components/shell/app-shell";

// Toutes les pages de ce groupe exigent une session et partagent la coque
// (barre latérale, barre du haut, navigation mobile).
export default function DashboardLayout({ children }: { children: ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
