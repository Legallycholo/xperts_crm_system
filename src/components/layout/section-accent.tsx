"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { sectionFor } from "./nav-config";

/** Tints the app for the current section: accent color, focus rings and the background glow ease to match. */
export function SectionAccent() {
  const pathname = usePathname();
  useEffect(() => {
    document.documentElement.dataset.section = sectionFor(pathname);
  }, [pathname]);
  return null;
}
