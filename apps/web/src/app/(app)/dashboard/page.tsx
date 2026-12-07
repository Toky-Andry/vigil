import { LayoutDashboard } from "lucide-react";
import { DashboardPage } from "@/components/auth/auth-gate";
import { Overview } from "@/components/overview";

export default function Dashboard() {
  return (
    <DashboardPage>
      <div className="flex items-center gap-2.5">
        <span className="grid size-8 shrink-0 place-items-center rounded-md bg-primary/10 text-primary">
          <LayoutDashboard size={18} aria-hidden="true" />
        </span>
        <h1 className="text-2xl font-semibold">Infrastructure Overview</h1>
      </div>
      <p className="mt-1 text-sm text-muted">
        Vue en direct des serveurs surveillés.
      </p>
      <div className="mt-6">
        <Overview />
      </div>
    </DashboardPage>
  );
}
