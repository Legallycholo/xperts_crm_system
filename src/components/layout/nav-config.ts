import { Bot, Clapperboard, GitBranch, House, Mail, Megaphone, Palette, Plug, Settings, Users, Wallet, type LucideIcon } from "lucide-react";

export type Section = "home" | "ads" | "money" | "customers" | "ai" | "other";

export type NavItem = {
  href: string;
  label: string;
  /** Shorter label for the phone tab bar. */
  short?: string;
  icon: LucideIcon;
  section: Section;
  /** Class for the icon's own "selected" animation (see globals.css). */
  iconClass?: string;
  ownerOnly?: boolean;
};

/** The four destinations in the phone tab bar, in order. Ask AI sits in the middle as an action. */
export const TABS: NavItem[] = [
  { href: "/", label: "Home", icon: House, section: "home", iconClass: "ti-home" },
  { href: "/marketing", label: "Ads & traffic", short: "Ads", icon: Megaphone, section: "ads", iconClass: "ti-ads" },
  { href: "/money", label: "Money", icon: Wallet, section: "money", iconClass: "ti-money" },
  { href: "/customers", label: "Customers", icon: Users, section: "customers", iconClass: "ti-customers" },
];

/** Pages that belong to a tab but have no room in the phone bar. */
export const MORE_ITEMS: NavItem[] = [
  { href: "/facebook", label: "Facebook", icon: Clapperboard, section: "ads" },
  { href: "/newsletter", label: "Newsletter", icon: Mail, section: "customers" },
];

/** Everything else lives in the drawer (phone) and the lower sidebar groups (desktop). */
export const AI_ITEMS: NavItem[] = [
  { href: "/agents", label: "AI Agents", icon: Bot, section: "ai" },
  { href: "/flows", label: "Flows", icon: GitBranch, section: "ai" },
];

export const WORKSPACE_ITEMS: NavItem[] = [
  { href: "/integrations", label: "Integrations", icon: Plug, section: "other" },
  { href: "/settings", label: "Settings", icon: Settings, section: "other" },
  { href: "/design", label: "Design system", icon: Palette, section: "other", ownerOnly: true },
];

export const ALL_ITEMS: NavItem[] = [...TABS, ...MORE_ITEMS, ...AI_ITEMS, ...WORKSPACE_ITEMS];

export function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

export function currentItem(pathname: string): NavItem | undefined {
  return ALL_ITEMS.find((i) => isActive(pathname, i.href));
}

export function sectionFor(pathname: string): Section {
  return currentItem(pathname)?.section ?? "other";
}

/** Index of the tab in the bar, or -1 when the page is not a tab. */
export function tabIndex(pathname: string) {
  return TABS.findIndex((t) => isActive(pathname, t.href));
}

/** Transition type for moving from the current page to `href`: slide by tab order, fade for everything else. */
export function directionTo(pathname: string, href: string): "nav-forward" | "nav-back" | "nav-fade" {
  const from = tabIndex(pathname);
  const to = TABS.findIndex((t) => t.href === href);
  if (from === -1 || to === -1 || from === to) return "nav-fade";
  return to > from ? "nav-forward" : "nav-back";
}
