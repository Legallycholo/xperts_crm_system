import { cn } from "@/lib/utils";

export type BarItem = { label: string; value: number; display: string; sub?: string };

/** Horizontal bars built from plain elements: scales to any width and stays readable on phones. */
export function BarList({ items, label }: { items: BarItem[]; label: string }) {
  const max = Math.max(...items.map((i) => i.value), 1);
  return (
    <ul aria-label={label} className="space-y-3">
      {items.map((item, i) => (
        <li key={item.label}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate font-medium text-ink-900">{item.label}</span>
            <span className="tabular shrink-0 text-ink-900">
              {item.display}
              {item.sub && <span className="ml-2 text-xs text-ink-600">{item.sub}</span>}
            </span>
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-brand-50">
            <div className={cn("h-full rounded-full", i === 0 ? "bg-brand-600" : "bg-brand-400")} style={{ width: `${(item.value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
