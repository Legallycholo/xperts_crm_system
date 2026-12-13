"use client";

import Link from "next/link";
import { useLayoutEffect, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { haptic } from "@/components/layout/shell-provider";
import { cn } from "@/lib/utils";

export type SegmentItem = { href: string; label: string; active: boolean; ariaLabel?: string };

/**
 * Pill group of links with a glass indicator that slides (with a little stretch) to the selected item.
 * The selected state lives in the URL. With `swipe`, a horizontal swipe on the page content moves to the
 * next or previous item; the pills stay as the button alternative.
 */
export function LinkSegmented({ items, label, className, swipe, size = "md" }: { items: SegmentItem[]; label: string; className?: string; swipe?: boolean; size?: "md" | "lg" }) {
  const navRef = useRef<HTMLElement>(null);
  const router = useRouter();
  const activeIndex = items.findIndex((i) => i.active);
  const [box, setBox] = useState<{ left: number; right: number; dir: "fwd" | "back" } | null>(null);
  const prevIndex = useRef(activeIndex);

  useLayoutEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const measure = () => {
      const el = nav.querySelector<HTMLElement>('[aria-current="true"]');
      if (!el) return setBox(null);
      const dir = activeIndex >= prevIndex.current ? "fwd" : "back";
      prevIndex.current = activeIndex;
      setBox({ left: el.offsetLeft, right: nav.clientWidth - el.offsetLeft - el.offsetWidth, dir });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(nav);
    return () => ro.disconnect();
  }, [activeIndex, items.length]);

  // Swipe on the page content to move between items.
  useEffect(() => {
    if (!swipe || activeIndex === -1) return;
    const main = document.getElementById("main");
    if (!main) return;
    let start: { x: number; y: number; t: number } | null = null;
    const onStart = (e: TouchEvent) => {
      const target = e.target as HTMLElement;
      if (e.touches.length !== 1 || target.closest("[data-swipe-ignore], .overflow-x-auto, .kpi-row, input, textarea, select, [role=slider]")) {
        start = null;
        return;
      }
      start = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() };
    };
    const onEnd = (e: TouchEvent) => {
      if (!start) return;
      const dx = e.changedTouches[0].clientX - start.x;
      const dy = e.changedTouches[0].clientY - start.y;
      const quick = Date.now() - start.t < 600;
      start = null;
      if (!quick || Math.abs(dx) < 70 || Math.abs(dy) > Math.abs(dx) * 0.6) return;
      const next = dx < 0 ? activeIndex + 1 : activeIndex - 1;
      if (next < 0 || next >= items.length) return;
      haptic();
      router.push(items[next].href, { scroll: false, transitionTypes: [dx < 0 ? "nav-forward" : "nav-back"] });
    };
    main.addEventListener("touchstart", onStart, { passive: true });
    main.addEventListener("touchend", onEnd, { passive: true });
    return () => {
      main.removeEventListener("touchstart", onStart);
      main.removeEventListener("touchend", onEnd);
    };
  }, [swipe, activeIndex, items, router]);

  return (
    <nav ref={navRef} aria-label={label} data-swipe-ignore className={cn("glass-1 relative inline-flex max-w-full overflow-x-auto rounded-full p-1 [scrollbar-width:none]", className)}>
      <span
        aria-hidden="true"
        data-dir={box?.dir}
        className={cn("liquid absolute top-1 bottom-1 rounded-full bg-[linear-gradient(180deg,#2563eb,#1d4ed8)] shadow-[inset_0_1px_0_rgb(255_255_255/0.3),0_4px_12px_-4px_rgb(29_78_216/0.6)]", !box && "opacity-0")}
        style={box ? { left: box.left, right: box.right } : undefined}
      />
      {items.map((item, i) => (
        <Link
          key={item.label}
          href={item.href}
          scroll={false}
          transitionTypes={[i > activeIndex ? "nav-forward" : "nav-back"]}
          aria-current={item.active ? "true" : undefined}
          aria-label={item.ariaLabel}
          onClick={() => haptic()}
          className={cn(
            "relative z-10 inline-flex min-w-11 shrink-0 items-center justify-center rounded-full px-3.5 text-sm font-medium whitespace-nowrap transition-colors duration-300",
            size === "lg" ? "h-10" : "h-10 md:h-8",
            item.active ? "text-white" : "text-ink-600 hover:text-brand-700",
          )}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
