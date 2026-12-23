"use client";

import Link from "next/link";
import { useLayoutEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { PanelLeftClose, PanelLeftOpen, Sparkles } from "lucide-react";
import { useAi } from "@/components/ai/ai-provider";
import { Badge } from "@/components/ui/badge";
import { ROLES } from "@/lib/auth/roles";
import { useSession } from "@/components/session-provider";
import { cn } from "@/lib/utils";
import { Logo } from "./logo";
import { SignOutButton } from "./sign-out-button";
import { AI_ITEMS, MORE_ITEMS, TABS, WORKSPACE_ITEMS, directionTo, isActive, type NavItem } from "./nav-config";
import { useShell } from "./shell-provider";
import { useNavHref } from "./use-nav-href";

/** Desktop and tablet-landscape navigation: a floating glass panel that can fold into an icon rail. */
export function Sidebar() {
  const pathname = usePathname();
  const href = useNavHref();
  const { role, email, companyName } = useSession();
  const { openPanel } = useAi();
  const { rail, toggleRail } = useShell();
  const navRef = useRef<HTMLElement>(null);
  const [box, setBox] = useState<{ top: number; bottom: number; dir: "fwd" | "back" } | null>(null);
  const lastTop = useRef<number | null>(null);

  // Vertical liquid indicator behind the current item.
  useLayoutEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const measure = () => {
      const el = nav.querySelector<HTMLElement>('[aria-current="page"]');
      if (!el) return setBox(null);
      const top = el.offsetTop;
      const dir = lastTop.current === null || top >= lastTop.current ? "fwd" : "back";
      lastTop.current = top;
      setBox({ top, bottom: nav.scrollHeight - top - el.offsetHeight, dir });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(nav);
    return () => ro.disconnect();
  }, [pathname, rail]);

  const items = (list: NavItem[]) =>
    list
      .filter((i) => !i.ownerOnly || role === "owner")
      .map((item) => {
        const on = isActive(pathname, item.href);
        const Icon = item.icon;
        return (
          <li key={item.href}>
            <Link
              href={href(item.href)}
              transitionTypes={[directionTo(pathname, item.href)]}
              aria-current={on ? "page" : undefined}
              title={rail ? item.label : undefined}
              aria-label={rail ? item.label : undefined}
              className={cn(
                "press relative z-10 flex h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors duration-300",
                rail && "justify-center px-0",
                on ? "text-(--accent-ink)" : "text-ink-600 hover:bg-white/50 hover:text-ink-900",
              )}
            >
              <span data-active={on} className="flex">
                <Icon className={cn("size-5 shrink-0", item.iconClass)} strokeWidth={on ? 2.2 : 1.8} aria-hidden="true" />
              </span>
              {!rail && item.label}
            </Link>
          </li>
        );
      });

  const group = (label: string) => (rail ? <li aria-hidden="true" className="mx-3 my-2 border-t border-line/80" /> : <li className="px-3 pt-4 pb-1 text-[11px] font-semibold tracking-wider text-ink-500 uppercase">{label}</li>);

  return (
    <aside
      style={{ viewTransitionName: "app-chrome-side" }}
      className={cn("glass-2 fixed top-3 bottom-3 left-3 z-30 hidden flex-col rounded-3xl transition-[width] duration-300 ease-(--ease-emphasized) lg:flex", rail ? "w-[76px]" : "w-60")}
    >
      <div className={cn("flex items-center px-4 pt-4 pb-2", rail ? "justify-center px-0" : "justify-between")}>
        {rail ? <Logo compact /> : <Logo />}
      </div>

      <div className={cn("px-3 pb-1", rail && "px-2")}>
        <button
          type="button"
          onClick={() => openPanel()}
          aria-label={rail ? "Ask AI" : undefined}
          title={rail ? "Ask AI" : undefined}
          className={cn("press ai-gradient shadow-glow flex h-11 w-full items-center gap-2 rounded-xl px-3 text-sm font-semibold text-white hover:brightness-110", rail && "justify-center px-0")}
        >
          <Sparkles className="size-5 shrink-0" aria-hidden="true" />
          {!rail && "Ask AI"}
        </button>
      </div>

      <nav ref={navRef} aria-label="Main" className="relative min-h-0 flex-1 overflow-y-auto px-3 [scrollbar-width:none]">
        <span
          aria-hidden="true"
          data-dir={box?.dir}
          className={cn("liquid absolute inset-x-3 rounded-xl bg-white/85 shadow-[inset_0_1px_0_white,0_0_0_1px_color-mix(in_oklab,var(--accent)_18%,transparent),var(--shadow-soft)]", !box && "opacity-0")}
          style={box ? { top: box.top, bottom: box.bottom } : undefined}
        />
        <ul className="relative">
          {group("Main")}
          {items(TABS.flatMap((t) => [t, ...MORE_ITEMS.filter((m) => m.section === t.section)]))}
          {group("AI")}
          {items(AI_ITEMS)}
          {group("Workspace")}
          {items(WORKSPACE_ITEMS)}
        </ul>
      </nav>

      <div className={cn("space-y-2 border-t border-white/60 px-4 py-3 text-xs text-ink-600", rail && "px-2")}>
        {!rail && (
          <>
            <p className="truncate font-medium text-ink-900">{companyName}</p>
            <p className="flex items-center gap-2">
              <span className="min-w-0 truncate">{email}</span>
              <Badge tone="brand">{ROLES.find((r) => r.role === role)?.label}</Badge>
            </p>
          </>
        )}
        <div className={cn("flex items-center", rail ? "flex-col gap-1" : "-ml-3 justify-between")}>
          {!rail && <SignOutButton />}
          <button
            type="button"
            onClick={toggleRail}
            aria-label={rail ? "Expand sidebar" : "Collapse sidebar"}
            title={rail ? "Expand sidebar" : "Collapse sidebar"}
            className="press inline-flex size-9 items-center justify-center rounded-lg text-ink-600 hover:bg-white/60 hover:text-ink-900"
          >
            {rail ? <PanelLeftOpen className="size-5" aria-hidden="true" /> : <PanelLeftClose className="size-5" aria-hidden="true" />}
          </button>
        </div>
      </div>
    </aside>
  );
}
