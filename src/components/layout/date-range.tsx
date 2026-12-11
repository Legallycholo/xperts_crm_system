"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { LinkSegmented } from "@/components/ui/link-segmented";
import { RANGES, parseRange } from "@/lib/data/ranges";

export function DateRange() {
  const pathname = usePathname();
  const params = useSearchParams();
  const current = parseRange(params.get("range") ?? undefined);
  const items = RANGES.map((r) => {
    const next = new URLSearchParams(params.toString());
    next.set("range", r.key);
    return { href: `${pathname}?${next.toString()}`, label: r.label, ariaLabel: `${r.label}, ${r.longLabel.toLowerCase()}`, active: r.key === current };
  });
  return <LinkSegmented items={items} label="Date range" />;
}
