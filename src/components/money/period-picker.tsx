import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { LinkSegmented } from "@/components/ui/link-segmented";
import { parsePeriod, periodContaining, shiftPeriod, spanSoFar, type Period, type PeriodKind } from "@/lib/finance/periods";

const KINDS: { kind: PeriodKind; label: string }[] = [
  { kind: "month", label: "Month" },
  { kind: "quarter", label: "Quarter" },
  { kind: "year", label: "Year" },
];
const ARROW = "press glass-1 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-ink-900";

/** Month / Quarter / Year, with arrows to move and Q1 to Q4 pills. Everything lives in the address, so it can be shared. */
export function PeriodPicker({ period, today, href }: { period: Period; today: string; href: (key: string) => string }) {
  const until = spanSoFar(period, today).end;
  const back = shiftPeriod(period, -1);
  const next = shiftPeriod(period, 1);
  const year = Number(period.start.slice(0, 4));
  const quarters = [1, 2, 3, 4].map((q) => parsePeriod(`${year}-Q${q}`, "9999-12-31")).filter((q) => q.start <= today);

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
      <LinkSegmented label="Period length" items={KINDS.map((k) => ({ href: href(periodContaining(k.kind, until).key), label: k.label, active: k.kind === period.kind }))} />
      <div className="flex flex-wrap items-center gap-2">
        {period.kind === "quarter" && <LinkSegmented label={`Quarters of ${year}`} items={quarters.map((q) => ({ href: href(q.key), label: q.key.slice(5), ariaLabel: q.label, active: q.key === period.key }))} />}
        <div className="flex items-center gap-1">
          <Link href={href(back.key)} scroll={false} className={ARROW} aria-label={`Previous: ${back.label}`}>
            <ChevronLeft className="size-5" aria-hidden="true" />
          </Link>
          <p className="min-w-36 text-center text-sm font-semibold text-ink-900" aria-live="polite">
            {period.label}
          </p>
          {next.start <= today ? (
            <Link href={href(next.key)} scroll={false} className={ARROW} aria-label={`Next: ${next.label}`}>
              <ChevronRight className="size-5" aria-hidden="true" />
            </Link>
          ) : (
            <span className={`${ARROW} opacity-40`} aria-hidden="true">
              <ChevronRight className="size-5" />
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
