"use client";

import Link from "next/link";
import { useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { CalendarDays, Check, ChevronDown } from "lucide-react";
import { LinkSegmented } from "@/components/ui/link-segmented";
import { Sheet } from "@/components/ui/sheet";
import { RANGES, parseRange } from "@/lib/data/ranges";
import { cn } from "@/lib/utils";
import { haptic } from "./shell-provider";

/** Desktop: a segmented pill. Phones: a chip that opens a bottom sheet (easier to hit with a thumb). */
export function DateRange() {
  const pathname = usePathname();
  const params = useSearchParams();
  const current = parseRange(params.get("range") ?? undefined);
  const [open, setOpen] = useState(false);
  const items = RANGES.map((r) => {
    const next = new URLSearchParams(params.toString());
    next.set("range", r.key);
    return { href: `${pathname}?${next.toString()}`, label: r.label, longLabel: r.longLabel, ariaLabel: `${r.label}, ${r.longLabel.toLowerCase()}`, active: r.key === current };
  });
  const currentItem = items.find((i) => i.active)!;

  // Money has its own month / quarter / year picker.
  if (pathname === "/money") return null;

  return (
    <>
      <div className="hidden md:block">
        <LinkSegmented items={items} label="Date range" />
      </div>
      <button
        type="button"
        onClick={() => {
          haptic();
          setOpen(true);
        }}
        aria-haspopup="dialog"
        aria-label={`${currentItem.label}, ${currentItem.longLabel.toLowerCase()}. Change date range`}
        className="press glass-1 inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-ink-900 md:hidden"
      >
        <CalendarDays className="size-4 text-(--accent-ink)" aria-hidden="true" />
        {currentItem.label}
        <ChevronDown className="size-4 text-ink-500" aria-hidden="true" />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Date range">
        <ul className="space-y-1 px-3 pb-2">
          {items.map((item) => (
            <li key={item.label}>
              <Link
                href={item.href}
                scroll={false}
                onClick={() => {
                  haptic();
                  setOpen(false);
                }}
                aria-current={item.active ? "true" : undefined}
                className={cn("press flex h-14 items-center justify-between rounded-2xl px-4 text-base font-medium", item.active ? "bg-brand-600 text-white shadow-soft" : "text-ink-900 hover:bg-white/70")}
              >
                {item.longLabel}
                {item.active && <Check className="size-5" aria-hidden="true" />}
              </Link>
            </li>
          ))}
        </ul>
        <p className="px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-xs text-ink-600">For months, quarters and years, open Money.</p>
      </Sheet>
    </>
  );
}
