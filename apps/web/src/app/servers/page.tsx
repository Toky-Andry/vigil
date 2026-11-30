import { DashboardPage } from "@/components/auth/auth-gate";
import { ServersView } from "@/components/servers/servers-view";

export default function ServersPage() {
  return (
    <DashboardPage>
      <ServersView />
    </DashboardPage>
  );
}
