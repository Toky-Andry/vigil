import { VigilLogo } from "@/components/icons/vigil-logo";
import { WorkspaceSwitcher } from "./workspace-switcher";
import { LiveIndicator } from "@/components/shell/live-indicator";
import { SystemStatus } from "@/components/shell/system-status";
import type { Incident } from "@/lib/incidents-api";
import { AccountMenu } from "@/components/shell/account-menu";

type Props = { incidents: Incident[] | null; apiDown: boolean; email: string };

const HEADER = [
  "sticky top-0 z-10 flex min-h-14 flex-wrap items-center justify-end gap-x-2 gap-y-1.5 border-b border-border",
  "bg-bg/80 px-4 py-2 backdrop-blur sm:flex-nowrap sm:gap-x-4 lg:px-6",
].join(" ");

export function Topbar({ incidents, apiDown, email }: Props) {
  return (
    <header className={HEADER}>
      <VigilLogo
        size={20}
        className="mr-auto text-sm font-semibold text-primary lg:hidden"
      />
      <WorkspaceSwitcher />
      <div className="order-last flex w-full flex-wrap items-center gap-x-3 gap-y-1.5 sm:order-none sm:w-auto sm:flex-nowrap">
        <LiveIndicator />
        <span aria-hidden="true" className="hidden h-3 w-px bg-border sm:block" />
        <SystemStatus incidents={incidents} apiDown={apiDown} />
      </div>
      <AccountMenu email={email} />
    </header>
  );
}
