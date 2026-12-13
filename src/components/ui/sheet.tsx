"use client";

import { useEffect, useId, useRef, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { X } from "lucide-react";
import { Button } from "./button";
import { cn } from "@/lib/utils";

type Variant = "sheet" | "panel" | "full";

/**
 * Native <dialog> (focus trap, Escape and backdrop come from the browser) dressed as a glass bottom sheet.
 * - Drag the handle or header down to dismiss: a quick flick or a pull past a third of the height closes it.
 * - `panel`: side panel from md up. `full`: nearly full screen on phones (the AI chat), side panel from md up.
 */
export function Sheet({ open, onClose, title, children, panel, variant, hideTitle }: { open: boolean; onClose: () => void; title: string; children: ReactNode; panel?: boolean; variant?: Variant; hideTitle?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const kind: Variant = variant ?? (panel ? "panel" : "sheet");
  const isPanel = kind !== "sheet";
  const drag = useRef<{ y: number; t: number; dy: number } | null>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const isPhone = () => window.matchMedia("(max-width: 767px)").matches || !isPanel;

  function onPointerDown(e: ReactPointerEvent) {
    if (!isPhone() || e.button !== 0) return;
    if ((e.target as HTMLElement).closest("button, a, input, textarea, select")) return;
    drag.current = { y: e.clientY, t: performance.now(), dy: 0 };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    ref.current?.classList.add("dragging");
  }
  function onPointerMove(e: ReactPointerEvent) {
    const d = drag.current;
    const dialog = ref.current;
    if (!d || !dialog) return;
    // Rubber band when pulled up, follow the finger when pulled down.
    const raw = e.clientY - d.y;
    d.dy = raw < 0 ? -Math.sqrt(-raw) * 2 : raw;
    dialog.style.transform = `translateY(${d.dy}px)`;
  }
  function onPointerUp() {
    const d = drag.current;
    const dialog = ref.current;
    drag.current = null;
    if (!d || !dialog) return;
    dialog.classList.remove("dragging");
    const velocity = d.dy / Math.max(1, performance.now() - d.t);
    const shouldClose = d.dy > dialog.offsetHeight / 3 || (velocity > 0.6 && d.dy > 24);
    dialog.style.transform = "";
    if (shouldClose) onClose();
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className={cn(
        "sheet glass-3 fixed inset-x-0 top-auto bottom-0 m-0 w-full max-w-none overflow-hidden rounded-t-3xl border-0 p-0 text-ink-900",
        kind === "full" ? "h-[calc(100dvh-max(env(safe-area-inset-top),0.75rem)-0.5rem)] max-h-none" : "max-h-[88dvh]",
        isPanel && "sheet-panel md:inset-y-0 md:right-0 md:left-auto md:h-dvh md:max-h-none md:w-[440px] md:rounded-none md:rounded-l-3xl",
      )}
    >
      <div className={cn("flex flex-col", kind === "full" ? "h-full" : "max-h-[88dvh]", isPanel && "md:h-dvh md:max-h-none")}>
        <div className="touch-none select-none" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
          <div className={cn("flex justify-center pt-2", isPanel && "md:hidden")} aria-hidden="true">
            <span className="h-1.5 w-10 rounded-full bg-ink-500/30" />
          </div>
          <div className="flex items-center justify-between gap-2 px-4 pt-1 pb-2 md:px-5 md:pt-3">
            <h2 id={titleId} className={cn("text-lg font-semibold tracking-tight", hideTitle && "sr-only")}>
              {title}
            </h2>
            <Button variant="ghost" size="icon" aria-label="Close" onClick={onClose} className="-mr-2 rounded-full">
              <X className="size-5" aria-hidden="true" />
            </Button>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
      </div>
    </dialog>
  );
}
