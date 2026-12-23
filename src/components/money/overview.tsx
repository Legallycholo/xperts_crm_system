import Link from "next/link";
import { AlertTriangle, Download } from "lucide-react";
import { BarList } from "@/components/charts/bar-list";
import { ProfitChart } from "@/components/charts/profit-chart";
import { buttonStyles } from "@/components/ui/button-styles";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { DataTable } from "@/components/ui/data-table";
import { KpiCard } from "@/components/ui/kpi-card";
import { INCOME_LABELS } from "@/lib/finance/categories";
import type { FinanceView } from "@/lib/finance/load";
import { shiftPeriod, type Period } from "@/lib/finance/periods";
import { atThisPace, type FinanceSummary } from "@/lib/finance/summary";
import { formatCurrency, formatMultiple, formatPercent } from "@/lib/metrics";

/** Change as a share of the earlier amount. Uses its size, so going from a loss to a profit reads as up. */
export const change = (now: number, before: number | undefined) => (before === undefined || before === 0 ? null : (now - before) / Math.abs(before));

function Note({ children }: { children: React.ReactNode }) {
  return (
    <p role="note" className="flex items-start gap-2 rounded-2xl bg-amber-50 px-3.5 py-3 text-sm text-ink-900">
      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

export function MoneyOverview({ view, period }: { view: FinanceView; period: Period }) {
  const { current: c, previous: p, yearAgo: y, running, daysSoFar, daysTotal } = view;
  const versus = running ? "same days before" : shiftPeriod(period, -1).label;
  const compare = (label: string, pick: (s: FinanceSummary) => number, show: (n: number) => string = formatCurrency) => ({ label, now: show(pick(c)), before: p ? show(pick(p)) : "-", yearAgo: y ? show(pick(y)) : "-" });
  const pace = running ? { income: atThisPace(c.income, daysSoFar, daysTotal), costs: atThisPace(c.costs, daysSoFar, daysTotal) } : null;

  return (
    <>
      <section aria-label={`Company money, ${period.label}`} tabIndex={0} className="kpi-row grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Money in" value={formatCurrency(c.income)} delta={change(c.income, p?.income)} versus={versus} />
        <KpiCard label="Costs" value={formatCurrency(c.costs)} delta={change(c.costs, p?.costs)} versus={versus} lowerIsBetter />
        <KpiCard label="Profit" value={formatCurrency(c.profit)} delta={change(c.profit, p?.profit)} versus={versus} hint={c.margin === null ? undefined : `${formatPercent(c.margin, 0)} of money in`} />
        <KpiCard label="Ad spend" value={formatCurrency(c.adSpend)} delta={change(c.adSpend, p?.adSpend)} versus={versus} lowerIsBetter hint={c.incomePerAdDollar === null ? undefined : `${formatMultiple(c.incomePerAdDollar)} total money in per ad dollar`} />
      </section>

      {c.income > 0 && !c.hasCosts && <Note>No costs are recorded for {period.label}, so profit only shows the money that came in. Add labor, supplies, fuel and other costs to see the real number.</Note>}
      {view.possibleDuplicates > 0 && (
        <Note>
          {view.possibleDuplicates} hand-entered {view.possibleDuplicates === 1 ? "payment looks" : "payments look"} like money Stripe already counts.{" "}
          <Link href={`/money?period=${period.key}&tab=in`} className="font-medium underline underline-offset-2">
            Review
          </Link>
        </Note>
      )}
      {c.notCounted.map((n) => (
        <Note key={n.label}>
          {formatCurrency(n.amount)} of typed-in {n.label} bills is not added to costs, because the ad account already reports that month&apos;s spend.
        </Note>
      ))}

      <Card>
        <CardHeader title="Last 12 months" description="Money in, costs and what was left." />
        <CardBody>
          <ProfitChart data={view.trend} />
        </CardBody>
      </Card>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="Where money came from" />
          <CardBody>
            {c.incomeBy.length ? (
              <BarList label="Money in by payment method" items={c.incomeBy.map((r) => ({ label: INCOME_LABELS[r.label] ?? r.label, value: r.amount, display: formatCurrency(r.amount) }))} />
            ) : (
              <p className="text-sm text-ink-600">Nothing recorded for {period.label}.</p>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Where money went" />
          <CardBody>
            {c.costsBy.length ? (
              <BarList label="Costs by category" items={c.costsBy.map((r) => ({ label: r.label, value: r.amount, display: formatCurrency(r.amount), sub: c.costs > 0 ? formatPercent(r.amount / c.costs, 0) : undefined }))} />
            ) : (
              <p className="text-sm text-ink-600">Nothing recorded for {period.label}.</p>
            )}
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader
          title="Compared with before"
          description={running ? `First ${daysSoFar} days of each period, so the comparison is fair. Winter is normally quieter, so last year is the better guide.` : "Winter is normally quieter, so last year is the better guide."}
          action={
            !view.isSample && (
              <a href={`/api/finance/export?period=${period.key}`} download className={buttonStyles({ variant: "secondary", size: "sm" })}>
                <Download className="size-4" aria-hidden="true" />
                Export
              </a>
            )
          }
        />
        <div className="mt-3 pb-1">
          <DataTable
            caption="Comparison with earlier periods"
            rows={[compare("Money in", (s) => s.income), compare("Costs", (s) => s.costs), compare("Profit", (s) => s.profit), compare("Ad spend", (s) => s.adSpend)]}
            rowKey={(r) => r.label}
            columns={[
              { header: "", primary: true, cell: (r) => r.label },
              { header: period.label, align: "right", cell: (r) => r.now },
              { header: shiftPeriod(period, -1).label, align: "right", cell: (r) => r.before },
              ...(period.kind === "year" ? [] : [{ header: "Same time last year", align: "right" as const, cell: (r: { yearAgo: string }) => r.yearAgo }]),
            ]}
          />
        </div>
        {pace?.income != null && pace.costs != null && (
          <p className="border-t border-line px-4 py-3 text-sm text-ink-600 md:px-5">
            At this pace {period.label} ends near {formatCurrency(pace.income)} in, {formatCurrency(pace.costs)} out and {formatCurrency(pace.income - pace.costs)} profit. A straight line that ignores season and one-off bills.
          </p>
        )}
      </Card>
      <p className="text-xs text-ink-600">Money counts on the day it was received. This is a view for running the business, not a tax record: sales tax and tips are not separated.</p>
    </>
  );
}
