import { WorkspaceSwitcher } from "./workspace-switcher";
import { LiveIndicator } from "@/components/shell/live-indicator";
import { SystemStatus } from "@/components/shell/system-status";
import type { Incident } from "@/lib/incidents-api";
import { AccountMenu } from "@/components/shell/account-menu";

type Props = { incidents: Incident[] | null; apiDown: boolean; email: string };

const HEADER = [
  "sticky top-0 z-10 flex h-14 items-center border-b border-border",
  "bg-bg/80 px-4 backdrop-blur lg:px-6",
].join(" ");

export function Topbar({ incidents, apiDown, email }: Props) {
  return (
    <header className={HEADER}>
      <span className="font-semibold lg:hidden">Vigil</span>
      <div className="ml-auto flex min-w-0 items-center gap-2 sm:gap-4">
        <WorkspaceSwitcher />
        <LiveIndicator />
        <SystemStatus incidents={incidents} apiDown={apiDown} />
        <AccountMenu email={email} />
      </div>
    </header>
  );
}
