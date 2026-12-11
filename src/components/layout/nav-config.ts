import { Bot, GitBranch, LayoutDashboard, Megaphone, Plug, Settings, Users, Wallet, type LucideIcon } from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon };

export const NAV: NavItem[] = [
  { href: "/", label: "Home", icon: LayoutDashboard },
  { href: "/marketing", label: "Marketing", icon: Megaphone },
  { href: "/money", label: "Money", icon: Wallet },
  { href: "/customers", label: "Customers", icon: Users },
  { href: "/agents", label: "AI Agents", icon: Bot },
  { href: "/flows", label: "Flows", icon: GitBranch },
  { href: "/integrations", label: "Integrations", icon: Plug },
  { href: "/settings", label: "Settings", icon: Settings },
];

export const MOBILE_TABS = NAV.slice(0, 4);
export const MOBILE_MORE = NAV.slice(4);

export function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}
