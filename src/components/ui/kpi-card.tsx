import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { Card } from "./card";
import { cn } from "@/lib/utils";

/** `delta` is a fraction (0.12 = +12%) or null when there is no prior period. `lowerIsBetter` flips good/bad for cost metrics. */
export function KpiCard({ label, value, delta, lowerIsBetter, hint }: { label: string; value: string; delta: number | null; lowerIsBetter?: boolean; hint?: string }) {
  const up = delta !== null && delta > 0.0005;
  const down = delta !== null && delta < -0.0005;
  const good = up ? !lowerIsBetter : down ? !!lowerIsBetter : null;
  const Icon = up ? ArrowUpRight : down ? ArrowDownRight : Minus;
  const text = delta === null ? "No prior period" : `${up ? "+" : ""}${(delta * 100).toFixed(1)}%`;
  return (
    <Card className="p-4">
      <p className="text-sm text-ink-600">{label}</p>
      <p className="tabular mt-1 text-2xl font-bold tracking-tight text-ink-900 md:text-[1.75rem]">{value}</p>
      <p className={cn("mt-1 flex items-center gap-1 text-xs font-medium", good === true && "text-good", good === false && "text-bad", good === null && "text-ink-600")}>
        <Icon className="size-3.5 shrink-0" aria-hidden="true" />
        <span>{text}</span>
        {good !== null && <span className="sr-only">{good ? ", improved" : ", worsened"}</span>}
      </p>
      {delta !== null && <p className="text-xs text-ink-600">vs prior period</p>}
      {hint && <p className="mt-1 text-xs text-ink-600">{hint}</p>}
    </Card>
  );
}
