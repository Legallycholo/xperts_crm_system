"use client";

import { Suspense } from "react";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAi } from "@/components/ai/ai-provider";
import { DATA_THROUGH } from "@/lib/mock-data";
import { DateRange } from "./date-range";
import { Logo } from "./logo";

export function Topbar() {
  const { openPanel } = useAi();
  return (
    <header className="sticky top-0 z-10 border-b border-line bg-white/95 backdrop-blur">
      <div className="flex items-center justify-between gap-3 px-4 py-2.5 lg:px-8">
        <div className="lg:hidden">
          <Logo />
        </div>
        <p className="hidden text-sm text-ink-600 lg:block">Sample data through {DATA_THROUGH}</p>
        <div className="flex items-center gap-3">
          <Suspense fallback={<div className="h-10 w-48" />}>
            <DateRange />
          </Suspense>
          <Button className="hidden lg:inline-flex" onClick={openPanel}>
            <Sparkles className="size-4" aria-hidden="true" />
            Ask AI
          </Button>
        </div>
      </div>
    </header>
  );
}
