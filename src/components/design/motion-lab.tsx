"use client";

import { startTransition, useState, ViewTransition } from "react";
import { Droplets, Play, Sparkles, X } from "lucide-react";
import { BarList } from "@/components/charts/bar-list";
import { Button } from "@/components/ui/button";
import { Odometer } from "@/components/ui/odometer";
import { useToast } from "@/components/ui/toast";
import { replayWash } from "@/components/layout/shell-provider";
import { cn } from "@/lib/utils";

const VALUES = ["$48,200", "$51,975", "$39,410", "$62,880", "$7,305"];

/** Live demos of each signature animation, with a button to replay it. */
export function MotionLab() {
  const toast = useToast();
  const [valueIndex, setValueIndex] = useState(0);
  const [bars, setBars] = useState(0);
  const [open, setOpen] = useState<string | null>(null);

  const demo = "surface rounded-2xl p-4 space-y-3";
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className={demo}>
        <p className="text-sm font-semibold">Odometer numbers</p>
        <p className="tabular text-3xl font-bold tracking-tight">
          <Odometer value={VALUES[valueIndex]} />
        </p>
        <Button variant="secondary" size="sm" onClick={() => setValueIndex((i) => (i + 1) % VALUES.length)}>
          <Play className="size-4" aria-hidden="true" />
          Change value
        </Button>
      </div>

      <div className={demo}>
        <p className="text-sm font-semibold">Bars grow in, one after another</p>
        <BarList
          key={bars}
          label="Example bars"
          items={[
            { label: "Calls from ads", value: 62, display: "62" },
            { label: "Website form", value: 41, display: "41" },
            { label: "Website calls", value: 23, display: "23" },
          ]}
        />
        <Button variant="secondary" size="sm" onClick={() => setBars((b) => b + 1)}>
          <Play className="size-4" aria-hidden="true" />
          Replay
        </Button>
      </div>

      <div className={demo}>
        <p className="text-sm font-semibold">Fresh wash and toasts</p>
        <p className="text-sm text-ink-600">The sheen sweeps the page once when content arrives or a sync finishes. Toasts drop from the top.</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={replayWash}>
            <Droplets className="size-4" aria-hidden="true" />
            Play wash
          </Button>
          <Button variant="secondary" size="sm" onClick={() => toast("Synced 412 rows from Google Ads")}>
            Success toast
          </Button>
          <Button variant="secondary" size="sm" onClick={() => toast("Could not reach Google. Try again.", "error")}>
            Error toast
          </Button>
        </div>
      </div>

      <div className={demo}>
        <p className="text-sm font-semibold">AI states</p>
        <div className="ai-thinking inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm text-ai-ink">
          <Sparkles className="size-4 animate-pulse" aria-hidden="true" />
          Looking at your numbers...
        </div>
        <p className="flex items-center gap-2 text-sm text-ink-600">
          <span className="live-dot size-2 rounded-full bg-emerald-500" aria-hidden="true" />
          Live data indicator
        </p>
      </div>

      <div className={cn(demo, "md:col-span-2")}>
        <p className="text-sm font-semibold">Card to detail morph</p>
        <p className="text-sm text-ink-600">Tap a card: it grows into its detail view and shrinks back. Used for the winning-videos wall.</p>
        {open === null ? (
          <div className="grid grid-cols-3 gap-3">
            {["Roof wash before/after", "Driveway 15s", "Deck restore"].map((name, i) => (
              <ViewTransition key={name} name={`demo-card-${i}`} share="morph" default="none">
                <button
                  type="button"
                  onClick={() => startTransition(() => setOpen(name))}
                  className="press lift glass-1 flex aspect-[4/5] flex-col justify-end rounded-2xl bg-[linear-gradient(160deg,#bfdbfe,#e0e7ff)] p-3 text-left text-sm font-semibold"
                >
                  {name}
                </button>
              </ViewTransition>
            ))}
          </div>
        ) : (
          <ViewTransition name={`demo-card-${["Roof wash before/after", "Driveway 15s", "Deck restore"].indexOf(open)}`} share="morph" default="none">
            <div className="glass-1 relative min-h-56 rounded-3xl bg-[linear-gradient(160deg,#bfdbfe,#e0e7ff)] p-5">
              <p className="text-lg font-bold">{open}</p>
              <p className="mt-1 text-sm text-ink-600">Spend, results, cost per result, hook rate and the funnel will live here.</p>
              <Button variant="ghost" size="icon" className="absolute top-2 right-2 rounded-full" aria-label="Close detail" onClick={() => startTransition(() => setOpen(null))}>
                <X className="size-5" aria-hidden="true" />
              </Button>
            </div>
          </ViewTransition>
        )}
      </div>
    </div>
  );
}
