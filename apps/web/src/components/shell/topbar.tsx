import { BrandMark } from "@/components/icons/brand-mark";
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
      <span className="mr-auto inline-flex items-center gap-2 font-semibold lg:hidden">
        <BrandMark size={20} className="text-primary" />
        Vigil
      </span>
      <WorkspaceSwitcher />
      <div className="order-last flex w-full flex-wrap items-center gap-2 sm:order-none sm:w-auto sm:flex-nowrap sm:gap-4">
        <LiveIndicator />
        <SystemStatus incidents={incidents} apiDown={apiDown} />
      </div>
      <AccountMenu email={email} />
    </header>
  );
}
