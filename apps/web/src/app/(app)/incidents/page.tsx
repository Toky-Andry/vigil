import { DashboardPage } from "@/components/auth/auth-gate";
import { IncidentsView } from "@/components/incidents/incidents-view";

export default function IncidentsPage() {
  return (
    <DashboardPage>
      <IncidentsView />
    </DashboardPage>
  );
}
