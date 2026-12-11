import Link from "next/link";
import { cn } from "@/lib/utils";

export type SegmentItem = { href: string; label: string; active: boolean; ariaLabel?: string };

/** Joined pill group of links. Server-rendered, so the selected state lives in the URL. */
export function LinkSegmented({ items, label, className }: { items: SegmentItem[]; label: string; className?: string }) {
  return (
    <nav aria-label={label} className={cn("inline-flex rounded-lg border border-line bg-white p-0.5", className)}>
      {items.map((item) => (
        <Link
          key={item.label}
          href={item.href}
          scroll={false}
          aria-current={item.active ? "true" : undefined}
          aria-label={item.ariaLabel}
          className={cn(
            "inline-flex h-10 min-w-11 items-center justify-center rounded-md px-3 text-sm font-medium transition-colors md:h-8",
            item.active ? "bg-brand-600 text-white" : "text-ink-600 hover:bg-brand-50 hover:text-brand-700",
          )}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
