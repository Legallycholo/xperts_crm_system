"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, useTransition, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { MessageSquare, RefreshCw, Sparkles, X } from "lucide-react";
import { recentQuestions, type RecentQuestion } from "@/app/(app)/agents/actions";
import { useAi } from "@/components/ai/ai-provider";
import { useSession } from "@/components/session-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { ROLES } from "@/lib/auth/roles";
import { cn } from "@/lib/utils";
import { Logo } from "./logo";
import { AI_ITEMS, MORE_ITEMS, TABS, WORKSPACE_ITEMS, directionTo, isActive, type NavItem } from "./nav-config";
import { haptic, useShell } from "./shell-provider";
import { SignOutButton } from "./sign-out-button";
import { useNavHref } from "./use-nav-href";

/**
 * Phone side drawer, like the Claude app's left panel: everything that is not a tab, plus recent AI questions.
 * Open it with the menu button or by swiping in from the left edge; swipe it back to close.
 */
export function Drawer({ status }: { status?: ReactNode }) {
  const { drawerOpen, openDrawer, closeDrawer } = useShell();
  const { openPanel } = useAi();
  const { email, role, companyName } = useSession();
  const pathname = usePathname();
  const router = useRouter();
  const href = useNavHref();
  const toast = useToast();
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [recent, setRecent] = useState<RecentQuestion[] | null>(null);
  const [refreshing, startRefresh] = useTransition();
  const drag = useRef<{ x: number; y: number; dx: number; t: number; horizontal: boolean | null } | null>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (drawerOpen && !dialog.open) dialog.showModal();
    if (!drawerOpen && dialog.open) dialog.close();
    if (drawerOpen) {
      recentQuestions()
        .then(setRecent)
        .catch(() => setRecent([]));
    }
  }, [drawerOpen]);

  // Close when the page changes (a link inside was followed).
  useEffect(() => {
    closeDrawer();
  }, [pathname, closeDrawer]);

  // Swipe in from the left edge to open.
  useEffect(() => {
    let start: { x: number; y: number } | null = null;
    const onStart = (e: TouchEvent) => {
      const t = e.touches[0];
      start = e.touches.length === 1 && t.clientX < 18 && window.innerWidth < 1024 ? { x: t.clientX, y: t.clientY } : null;
    };
    const onMove = (e: TouchEvent) => {
      if (!start) return;
      const t = e.touches[0];
      if (t.clientX - start.x > 48 && Math.abs(t.clientY - start.y) < 40) {
        start = null;
        haptic();
        openDrawer();
      }
    };
    document.addEventListener("touchstart", onStart, { passive: true });
    document.addEventListener("touchmove", onMove, { passive: true });
    return () => {
      document.removeEventListener("touchstart", onStart);
      document.removeEventListener("touchmove", onMove);
    };
  }, [openDrawer]);

  function onPointerDown(e: ReactPointerEvent) {
    if (e.pointerType === "mouse") return;
    drag.current = { x: e.clientX, y: e.clientY, dx: 0, t: performance.now(), horizontal: null };
  }
  function onPointerMove(e: ReactPointerEvent) {
    const d = drag.current;
    const dialog = ref.current;
    if (!d || !dialog) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (d.horizontal === null && Math.abs(dx) + Math.abs(dy) > 8) d.horizontal = Math.abs(dx) > Math.abs(dy);
    if (!d.horizontal) return;
    d.dx = Math.min(0, dx);
    dialog.classList.add("dragging");
    dialog.style.transform = `translateX(${d.dx}px)`;
  }
  function onPointerEnd() {
    const d = drag.current;
    const dialog = ref.current;
    drag.current = null;
    if (!d || !dialog || !d.horizontal) return;
    dialog.classList.remove("dragging");
    dialog.style.transform = "";
    const velocity = -d.dx / Math.max(1, performance.now() - d.t);
    if (-d.dx > dialog.offsetWidth / 3 || velocity > 0.5) closeDrawer();
  }

  function refresh() {
    startRefresh(() => {
      router.refresh();
    });
    toast("Numbers refreshed", "info");
  }

  const link = (item: NavItem) => {
    const on = isActive(pathname, item.href);
    const Icon = item.icon;
    return (
      <li key={item.href}>
        <Link
          href={href(item.href)}
          transitionTypes={[directionTo(pathname, item.href)]}
          aria-current={on ? "page" : undefined}
          className={cn("press flex h-12 items-center gap-3 rounded-2xl px-3 text-[15px] font-medium transition-colors", on ? "bg-white/90 text-brand-700 shadow-soft" : "text-ink-900 hover:bg-white/60")}
        >
          <Icon className={cn("size-5", on ? "text-brand-600" : "text-ink-600")} aria-hidden="true" />
          {item.label}
        </Link>
      </li>
    );
  };

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={closeDrawer}
      onClick={(e) => {
        if (e.target === ref.current) closeDrawer();
      }}
      className="drawer glass-3 fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-[min(86vw,340px)] max-w-none rounded-r-3xl border-0 p-0 text-ink-900 lg:hidden"
    >
      <div className="flex h-full touch-pan-y flex-col pt-[max(env(safe-area-inset-top),0.75rem)] pb-[max(env(safe-area-inset-bottom),0.75rem)]" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd}>
        <div className="flex items-center justify-between px-4">
          <Logo />
          <h2 id={titleId} className="sr-only">
            Menu
          </h2>
          <Button variant="ghost" size="icon" className="rounded-full" aria-label="Close menu" onClick={closeDrawer}>
            <X className="size-5" aria-hidden="true" />
          </Button>
        </div>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-3 pt-3">
          <Button
            variant="ai"
            className="h-12 w-full justify-start rounded-2xl px-4 text-[15px]"
            onClick={() => {
              closeDrawer();
              openPanel([]);
            }}
          >
            <Sparkles className="size-5" aria-hidden="true" />
            New question for AI
          </Button>

          <nav aria-label="All sections" className="space-y-5">
            <section>
              <h3 className="px-3 pb-1 text-xs font-semibold tracking-wide text-ink-600 uppercase">Main</h3>
              <ul className="space-y-0.5">{TABS.flatMap((t) => [t, ...MORE_ITEMS.filter((m) => m.section === t.section)]).map(link)}</ul>
            </section>
            <section>
              <h3 className="px-3 pb-1 text-xs font-semibold tracking-wide text-ink-600 uppercase">AI</h3>
              <ul className="space-y-0.5">{AI_ITEMS.map(link)}</ul>
            </section>
            <section>
              <h3 className="px-3 pb-1 text-xs font-semibold tracking-wide text-ink-600 uppercase">Workspace</h3>
              <ul className="space-y-0.5">{WORKSPACE_ITEMS.filter((i) => !i.ownerOnly || role === "owner").map(link)}</ul>
            </section>
          </nav>

          <section aria-labelledby={`${titleId}-recent`}>
            <h3 id={`${titleId}-recent`} className="px-3 pb-1 text-xs font-semibold tracking-wide text-ink-600 uppercase">
              Recent questions
            </h3>
            {recent === null ? (
              <div className="space-y-2 px-3 py-1" aria-hidden="true">
                <div className="skeleton h-4 w-4/5 rounded-full" />
                <div className="skeleton h-4 w-3/5 rounded-full" />
              </div>
            ) : recent.length === 0 ? (
              <p className="px-3 py-1 text-sm text-ink-600">Questions you ask the AI show up here.</p>
            ) : (
              <ul className="space-y-0.5">
                {recent.map((q) => (
                  <li key={q.id}>
                    <button
                      type="button"
                      className="press flex min-h-11 w-full items-center gap-3 rounded-2xl px-3 py-2 text-left text-sm text-ink-900 hover:bg-white/60"
                      onClick={() => {
                        closeDrawer();
                        openPanel([
                          { id: 1, from: "user", text: q.question },
                          { id: 2, from: "assistant", text: q.answer, source: q.source },
                        ]);
                      }}
                    >
                      <MessageSquare className="size-4 shrink-0 text-ink-500" aria-hidden="true" />
                      <span className="line-clamp-2">{q.question}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div className="mx-3 mt-2 space-y-2 rounded-2xl bg-white/70 p-3 text-sm shadow-soft">
          <div className="flex items-center justify-between gap-2">
            <p className="min-w-0 truncate text-xs text-ink-600">{status}</p>
            <Button variant="ghost" size="sm" className="-mr-2 shrink-0" onClick={refresh} loading={refreshing}>
              <RefreshCw className="size-4" aria-hidden="true" />
              Refresh
            </Button>
          </div>
          <div className="border-t border-line pt-2">
            <p className="truncate font-medium text-ink-900">{companyName}</p>
            <p className="flex items-center gap-2 truncate text-xs text-ink-600">
              <span className="truncate">{email}</span>
              <Badge tone="brand">{ROLES.find((r) => r.role === role)?.label}</Badge>
            </p>
            <SignOutButton className="-ml-3 mt-1" />
          </div>
        </div>
      </div>
    </dialog>
  );
}
