import { cn } from "@/lib/utils";

export function Progress({ value, tone = "brand", label }: { value: number; tone?: "brand" | "warn" | "bad"; label: string }) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)} className="h-2.5 w-full overflow-hidden rounded-full bg-brand-100/80 shadow-[inset_0_1px_2px_rgb(15_23_42/0.06)]">
      <div className={cn("grow-x h-full rounded-full", tone === "brand" && "bg-[linear-gradient(90deg,#60a5fa,#1d4ed8)]", tone === "warn" && "bg-[linear-gradient(90deg,#fbbf24,#d97706)]", tone === "bad" && "bg-[linear-gradient(90deg,#f87171,#dc2626)]")} style={{ width: `${pct}%` }} />
    </div>
  );
}
