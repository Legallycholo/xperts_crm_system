"use client";

import { Suspense, useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Menu, Sparkles } from "lucide-react";
import { useAi } from "@/components/ai/ai-provider";
import { cn } from "@/lib/utils";
import { DateRange } from "./date-range";
import { Logo } from "./logo";
import { currentItem } from "./nav-config";
import { haptic, useShell } from "./shell-provider";

/**
 * Glass top bar. On phones: menu (drawer), the page title once the large title has scrolled away, alerts and
 * the date range. On desktop: data status, alerts, date range and Ask AI.
 */
export function Topbar({ status, bell }: { status: ReactNode; bell?: ReactNode }) {
  const { openPanel } = useAi();
  const { openDrawer } = useShell();
  const pathname = usePathname();
  const title = currentItem(pathname)?.label ?? "";
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setScrolled(window.scrollY > 48));
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
    };
  }, [pathname]);

  return (
    <header className="sticky top-0 z-20 px-2 pt-[max(env(safe-area-inset-top),0.5rem)] lg:px-6 lg:pt-3">
      <div
        style={{ viewTransitionName: "app-chrome-top" }}
        className={cn(
          "flex h-14 items-center justify-between gap-2 rounded-full px-2 transition-[background-color,box-shadow,border-color] duration-300 lg:px-4",
          scrolled ? "glass-2" : "border border-transparent",
        )}
      >
        <div className="flex min-w-0 items-center gap-1 lg:hidden">
          <button
            type="button"
            onClick={() => {
              haptic();
              openDrawer();
            }}
            aria-label="Open menu"
            aria-haspopup="dialog"
            className="press inline-flex size-11 shrink-0 items-center justify-center rounded-full text-ink-900 hover:bg-white/70"
          >
            <Menu className="size-[22px]" aria-hidden="true" />
          </button>
          <div className="relative h-11 min-w-0 flex-1">
            <div className={cn("absolute inset-y-0 left-0 flex items-center transition-all duration-300", scrolled ? "-translate-y-2 opacity-0" : "opacity-100")} aria-hidden={scrolled}>
              <Logo size="sm" />
            </div>
            <p className={cn("absolute inset-y-0 left-0 flex items-center truncate text-[17px] font-semibold tracking-tight text-ink-900 transition-all duration-300", scrolled ? "opacity-100" : "translate-y-2 opacity-0")} aria-hidden={!scrolled}>
              {title}
            </p>
          </div>
        </div>
        <p className="hidden min-h-5 items-center gap-2 text-sm text-ink-600 lg:flex">
          <span className={cn("hidden text-base font-semibold tracking-tight text-ink-900 transition-opacity duration-300 xl:inline", scrolled ? "opacity-100" : "opacity-0")} aria-hidden={!scrolled}>
            {title}
          </span>
          {status}
        </p>
        <div className="flex shrink-0 items-center gap-1 md:gap-2">
          {bell}
          <Suspense fallback={<div className="h-10 w-20 md:w-48" />}>
            <DateRange />
          </Suspense>
          <button
            type="button"
            onClick={() => openPanel()}
            className="press ai-gradient shadow-glow hidden h-10 items-center gap-2 rounded-full px-4 text-sm font-semibold text-white hover:brightness-110 lg:inline-flex"
          >
            <Sparkles className="size-4" aria-hidden="true" />
            Ask AI
          </button>
        </div>
      </div>
    </header>
  );
}
