"use client";

import { ViewTransition, type ReactNode } from "react";
import { usePathname } from "next/navigation";

const MOVES = { "nav-forward": "nav-forward", "nav-back": "nav-back", "nav-fade": "page-in", default: "page-in" };
const LEAVES = { "nav-forward": "nav-forward", "nav-back": "nav-back", "nav-fade": "page-out", default: "page-out" };

/**
 * Page changes: tabs slide in the direction you moved, other pages rise and fade in. The top bar, tab bar and
 * sidebar are anchored (named in globals.css) so only the content moves. A one-time "fresh wash" sheen plays as
 * each page arrives. Browsers without view transitions just show the new page.
 */
export function RouteTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return (
    <ViewTransition key={pathname} enter={MOVES} exit={LEAVES} default="none">
      <div className="wash space-y-6">{children}</div>
    </ViewTransition>
  );
}
