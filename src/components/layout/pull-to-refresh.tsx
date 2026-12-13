"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { haptic } from "./shell-provider";

const TRIGGER = 76;

/**
 * Phones: pull down at the top of a page to reload its numbers. A water drop fills as you pull, then splashes
 * into a spinner. The Refresh button in the menu does the same for people who prefer a button.
 */
export function PullToRefresh() {
  const router = useRouter();
  const toast = useToast();
  const [pull, setPull] = useState(0);
  const [pending, startTransition] = useTransition();
  const [splash, setSplash] = useState(false);
  const start = useRef<{ y: number; x: number } | null>(null);
  const armed = useRef(false);
  const wasPending = useRef(false);

  useEffect(() => {
    if (wasPending.current && !pending) toast("Numbers refreshed", "info");
    wasPending.current = pending;
  }, [pending, toast]);

  useEffect(() => {
    if (!window.matchMedia("(pointer: coarse)").matches) return;
    const onStart = (e: TouchEvent) => {
      const target = e.target as HTMLElement;
      if (window.scrollY > 0 || e.touches.length !== 1 || document.querySelector("dialog[open]") || target.closest("[data-swipe-ignore]")) {
        start.current = null;
        return;
      }
      start.current = { y: e.touches[0].clientY, x: e.touches[0].clientX };
      armed.current = false;
    };
    const onMove = (e: TouchEvent) => {
      if (!start.current) return;
      const dy = e.touches[0].clientY - start.current.y;
      const dx = Math.abs(e.touches[0].clientX - start.current.x);
      if (dy <= 0 || dx > dy || window.scrollY > 0) {
        setPull(0);
        return;
      }
      // Resistance: the further you pull, the slower it follows.
      const distance = Math.min(130, dy * 0.5);
      if (distance >= TRIGGER && !armed.current) {
        armed.current = true;
        haptic(10);
      } else if (distance < TRIGGER) {
        armed.current = false;
      }
      setPull(distance);
    };
    const onEnd = () => {
      if (!start.current) return;
      start.current = null;
      if (armed.current) {
        armed.current = false;
        setSplash(true);
        startTransition(() => router.refresh());
      }
      setPull(0);
    };
    document.addEventListener("touchstart", onStart, { passive: true });
    document.addEventListener("touchmove", onMove, { passive: true });
    document.addEventListener("touchend", onEnd, { passive: true });
    document.addEventListener("touchcancel", onEnd, { passive: true });
    return () => {
      document.removeEventListener("touchstart", onStart);
      document.removeEventListener("touchmove", onMove);
      document.removeEventListener("touchend", onEnd);
      document.removeEventListener("touchcancel", onEnd);
    };
  }, [router]);

  const visible = pull > 4 || pending;
  const fill = Math.min(1, pull / TRIGGER);
  const y = pending ? 64 : pull;

  return (
    <div
      aria-hidden="true"
      className={cn("pointer-events-none fixed inset-x-0 top-0 z-40 flex justify-center lg:hidden", !visible && "opacity-0")}
      style={{ transform: `translateY(${y - 40}px)`, transition: pull > 0 ? "none" : "transform 320ms var(--ease-spring), opacity 200ms" }}
    >
      <div className="glass-2 flex size-11 items-center justify-center rounded-full" style={splash ? { animation: "splash 420ms var(--ease-bounce)" } : undefined} onAnimationEnd={() => setSplash(false)}>
        {pending ? (
          <span className="size-5 animate-spin rounded-full border-2 border-brand-200 border-t-brand-600" />
        ) : (
          <svg viewBox="0 0 24 24" className="size-6" style={{ transform: `rotate(${fill * 180}deg) scale(${0.7 + fill * 0.3})` }}>
            <defs>
              <clipPath id="ptr-drop">
                <path d="M12 2.5c3.6 4.3 6.5 7.9 6.5 11.4a6.5 6.5 0 0 1-13 0C5.5 10.4 8.4 6.8 12 2.5Z" />
              </clipPath>
            </defs>
            <path d="M12 2.5c3.6 4.3 6.5 7.9 6.5 11.4a6.5 6.5 0 0 1-13 0C5.5 10.4 8.4 6.8 12 2.5Z" fill="#dbeafe" stroke="#1d4ed8" strokeWidth="1.5" />
            <rect x="0" y={21 - fill * 19} width="24" height="24" fill="#2563eb" clipPath="url(#ptr-drop)" />
          </svg>
        )}
      </div>
    </div>
  );
}
