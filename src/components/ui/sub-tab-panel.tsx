import { ViewTransition, type ReactNode } from "react";

const ENTER = { "nav-forward": "nav-forward", "nav-back": "nav-back", default: "page-in" };
const EXIT = { "nav-forward": "nav-forward", "nav-back": "nav-back", default: "page-out" };

/** Content under swipeable sub-tabs: slides in the direction of the tab you moved to. Key it by the tab. */
export function SubTabPanel({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter={ENTER} exit={EXIT} default="none">
      <div className="space-y-6">{children}</div>
    </ViewTransition>
  );
}
