import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { Card } from "./card";
import { Odometer } from "./odometer";
import { cn } from "@/lib/utils";

/** `delta` is a fraction (0.12 = +12%) or null when there is no prior period. `lowerIsBetter` flips good/bad for cost metrics. */
export function KpiCard({ label, value, delta, lowerIsBetter, hint, versus = "prior period" }: { label: string; value: string; delta: number | null; lowerIsBetter?: boolean; hint?: string; /** What the change is measured against, for example "Nov 1-23". */ versus?: string }) {
  const up = delta !== null && delta > 0.0005;
  const down = delta !== null && delta < -0.0005;
  const good = up ? !lowerIsBetter : down ? !!lowerIsBetter : null;
  const Icon = up ? ArrowUpRight : down ? ArrowDownRight : Minus;
  const text = delta === null ? "No prior period" : `${up ? "+" : ""}${(delta * 100).toFixed(1)}%`;
  return (
    <Card variant="glass" lift className="flex h-full flex-col p-4">
      <p className="text-sm text-ink-600">{label}</p>
      <p className="tabular mt-1 text-2xl font-bold tracking-tight text-ink-900 md:text-[1.75rem]">
        <Odometer value={value} />
      </p>
      <p className="mt-auto flex flex-wrap items-center gap-1 pt-1.5 text-xs font-medium">
        <span
          className={cn(
            "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5",
            good === true && "bg-green-100/80 text-good",
            good === false && "bg-red-100/80 text-red-700",
            good === null && "bg-slate-100/80 text-ink-600",
          )}
        >
          <Icon className="size-3.5 shrink-0" aria-hidden="true" />
          <span>{text}</span>
        </span>
        {good !== null && <span className="sr-only">{good ? ", improved" : ", worsened"}</span>}
        {delta !== null && <span className="text-ink-600">vs {versus}</span>}
      </p>
      {hint && <p title={hint} className="mt-1 text-xs leading-snug text-ink-600 max-md:line-clamp-1">{hint}</p>}
    </Card>
  );
}
