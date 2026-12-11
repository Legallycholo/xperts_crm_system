"use client";

import { useSearchParams } from "next/navigation";

/** Keeps the selected date range when moving between sections. */
export function useNavHref() {
  const range = useSearchParams().get("range");
  return (href: string) => (range ? `${href}?range=${range}` : href);
}
