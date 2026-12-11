import { cn } from "@/lib/utils";

export function Progress({ value, tone = "brand", label }: { value: number; tone?: "brand" | "warn" | "bad"; label: string }) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)} className="h-2 w-full overflow-hidden rounded-full bg-brand-100">
      <div className={cn("h-full rounded-full", tone === "brand" && "bg-brand-600", tone === "warn" && "bg-amber-600", tone === "bad" && "bg-bad")} style={{ width: `${pct}%` }} />
    </div>
  );
}
