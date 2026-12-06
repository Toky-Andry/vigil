import { DashboardPage } from "@/components/auth/auth-gate";
import { Overview } from "@/components/overview";

export default function Dashboard() {
  return (
    <DashboardPage>
      <h1 className="text-2xl font-semibold">Infrastructure Overview</h1>
      <p className="mt-1 text-sm text-muted">
        Vue en direct des serveurs surveillés.
      </p>
      <div className="mt-6">
        <Overview />
      </div>
    </DashboardPage>
  );
}
