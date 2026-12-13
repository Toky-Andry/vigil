import {
  Bell,
  FlaskConical,
  LayoutDashboard,
  Server,
  Settings,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  enabled: boolean;
};

export const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Vue d’ensemble", icon: LayoutDashboard, enabled: true },
  { href: "/servers", label: "Serveurs", icon: Server, enabled: true },
  { href: "/alerts", label: "Alertes", icon: Bell, enabled: true },
  { href: "/incidents", label: "Incidents", icon: TriangleAlert, enabled: true },
  { href: "/methods", label: "Détection", icon: FlaskConical, enabled: true },
  { href: "/settings", label: "Paramètres", icon: Settings, enabled: true },
];

export function isActive(href: string, pathname: string): boolean {
  return pathname === href || pathname.startsWith(href + "/");
}
