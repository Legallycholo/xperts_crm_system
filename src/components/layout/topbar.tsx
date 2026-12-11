"use client";

import { Suspense, type ReactNode } from "react";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAi } from "@/components/ai/ai-provider";
import { DateRange } from "./date-range";
import { Logo } from "./logo";

export function Topbar({ status, bell }: { status: ReactNode; bell?: ReactNode }) {
  const { openPanel } = useAi();
  return (
    <header className="sticky top-0 z-10 border-b border-line bg-white/95 backdrop-blur">
      <div className="flex items-center justify-between gap-3 px-4 py-2.5 lg:px-8">
        <div className="lg:hidden">
          <Logo />
        </div>
        <p className="hidden min-h-5 text-sm text-ink-600 lg:block">{status}</p>
        <div className="flex items-center gap-2 md:gap-3">
          {bell}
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
