"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Sparkles } from "lucide-react";
import { useAi } from "@/components/ai/ai-provider";
import { cn } from "@/lib/utils";
import { TABS, directionTo, isActive, tabIndex } from "./nav-config";
import { haptic } from "./shell-provider";
import { useNavHref } from "./use-nav-href";

/** Slot positions in the five-column bar: two tabs, Ask AI, two tabs. */
const SLOT = [0, 1, 3, 4];

/**
 * Phone navigation: a floating glass pill. A liquid droplet sits behind the active tab and stretches to the
 * next one; each icon has its own small move when selected; Ask AI is the raised button in the middle.
 */
export function TabBar() {
  const pathname = usePathname();
  const href = useNavHref();
  const { openPanel } = useAi();
  const active = tabIndex(pathname);
  const prev = useRef(active);
  const [dir, setDir] = useState<"fwd" | "back">("fwd");
  const [aiPop, setAiPop] = useState(false);

  useEffect(() => {
    if (active === -1 || prev.current === active) return;
    setDir(prev.current === -1 || active > prev.current ? "fwd" : "back");
    prev.current = active;
  }, [active]);

  const slot = active === -1 ? null : SLOT[active];

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-3 bottom-[max(env(safe-area-inset-bottom),0.625rem)] z-30 lg:hidden"
    >
      <div style={{ viewTransitionName: "app-chrome-tabs" }} className="glass-2 relative mx-auto grid h-(--tabbar-h) max-w-md grid-cols-5 items-center rounded-full px-1">
        <span
          aria-hidden="true"
          data-dir={dir}
          className={cn(
            "liquid absolute top-1.5 bottom-1.5 rounded-full bg-[color-mix(in_oklab,var(--accent)_14%,white)] shadow-[inset_0_1px_0_white,inset_0_0_0_1px_color-mix(in_oklab,var(--accent)_22%,transparent)]",
            slot === null && "opacity-0",
          )}
          style={{ left: `calc(${(slot ?? 0) * 20}% + 4px)`, right: `calc(${(4 - (slot ?? 0)) * 20}% + 4px)` }}
        />
        {TABS.map((t, i) => {
          const on = isActive(pathname, t.href);
          const Icon = t.icon;
          return (
            <Link
              key={t.href}
              href={href(t.href)}
              transitionTypes={[directionTo(pathname, t.href)]}
              aria-current={on ? "page" : undefined}
              onClick={() => haptic()}
              style={{ gridColumnStart: SLOT[i] + 1 }}
              className={cn("press relative z-10 flex h-full flex-col items-center justify-center gap-0.5 text-[11px] font-semibold tracking-tight transition-colors duration-300", on ? "text-(--accent-ink)" : "text-ink-600")}
            >
              <span data-active={on} className="flex">
                <Icon className={cn("size-[22px]", t.iconClass)} strokeWidth={on ? 2.2 : 1.8} aria-hidden="true" />
              </span>
              {t.short ?? t.label}
            </Link>
          );
        })}
        <div className="relative z-10 flex justify-center" style={{ gridColumnStart: 3, gridRowStart: 1 }}>
          <button
            type="button"
            onClick={() => {
              haptic(12);
              setAiPop(true);
              openPanel();
            }}
            aria-label="Ask AI"
            aria-haspopup="dialog"
            className="press ai-gradient shadow-glow -mt-7 flex size-14 items-center justify-center rounded-full text-white ring-4 ring-white/70"
          >
            <Sparkles className={cn("size-6", aiPop && "ti-ai-pop")} onAnimationEnd={() => setAiPop(false)} aria-hidden="true" />
          </button>
        </div>
      </div>
    </nav>
  );
}
