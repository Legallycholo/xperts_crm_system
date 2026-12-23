import type { Metadata } from "next";
import Link from "next/link";
import { AddExpenseButton, AddRevenueButton } from "@/components/money/money-forms";
import { Budgets, Costs, MoneyIn } from "@/components/money/lists";
import { MoneyOverview } from "@/components/money/overview";
import { PossibleDuplicates, StripePayments } from "@/components/money/stripe-payments";
import { PeriodPicker } from "@/components/money/period-picker";
import { Can } from "@/components/can";
import { LinkSegmented } from "@/components/ui/link-segmented";
import { PageHeader } from "@/components/ui/page-header";
import { SubTabPanel } from "@/components/ui/sub-tab-panel";
import { requireSession } from "@/lib/auth/guard";
import { loadFinance } from "@/lib/finance/load";
import { isRunning, parsePeriod, spanSoFar, todayIn } from "@/lib/finance/periods";

export const metadata: Metadata = { title: "Money" };

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "in", label: "Money in" },
  { key: "costs", label: "Costs" },
  { key: "budgets", label: "Budgets" },
] as const;

export default async function MoneyPage({ searchParams }: { searchParams: Promise<{ period?: string; tab?: string }> }) {
  const sp = await searchParams;
  const session = await requireSession();
  const today = todayIn(session.timeZone);
  const period = parsePeriod(sp.period, today);
  const tab = TABS.find((t) => t.key === sp.tab)?.key ?? "overview";
  const href = (key: string, t: string = tab) => `/money?period=${key}&tab=${t}`;

  return (
    <>
      <PageHeader title="Money" description="What came in, what went out and what was left." />
      <LinkSegmented items={TABS.map((t) => ({ href: href(period.key, t.key), label: t.label, active: t.key === tab }))} label="Money sections" swipe size="lg" />
      <PeriodPicker period={period} today={today} href={(key) => href(key)} />
      {session.role === "owner" && session.timeZone === "UTC" && (
        <p role="note" className="rounded-2xl bg-amber-50 px-3.5 py-3 text-sm text-ink-900">
          Your company time zone is still UTC, so evening payments can land on the next day.{" "}
          <Link href="/settings" className="font-medium underline underline-offset-2">
            Set your time zone
          </Link>
          .
        </p>
      )}
      <SubTabPanel key={tab}>
        {tab === "overview" && <Overview session={session} period={period} />}
        {tab === "in" && (
          <>
            <PossibleDuplicates session={session} />
            <StripePayments session={session} period={period} />
            <MoneyIn session={session} period={period} today={today} />
          </>
        )}
        {tab === "costs" && <Costs session={session} period={period} today={today} />}
        {tab === "budgets" && <Budgets session={session} period={period} span={spanSoFar(period, today)} running={isRunning(period, today)} />}
      </SubTabPanel>
    </>
  );
}

async function Overview({ session, period }: { session: Awaited<ReturnType<typeof requireSession>>; period: ReturnType<typeof parsePeriod> }) {
  const view = await loadFinance(session, period);
  return (
    <>
      {view.isSample && (
        <div role="note" className="glass-1 flex flex-col gap-3 rounded-2xl px-3.5 py-3 text-sm text-brand-900 sm:flex-row sm:items-center sm:justify-between">
          <p>
            <strong className="font-semibold">Sample data.</strong> These numbers are made up to show the page. Record your first payment or cost and they are replaced by your own.
          </p>
          <Can permission="budgets:edit">
            <div className="flex shrink-0 flex-wrap gap-2">
              <AddRevenueButton today={view.today} />
              <AddExpenseButton today={view.today} />
            </div>
          </Can>
        </div>
      )}
      <MoneyOverview view={view} period={period} />
    </>
  );
}
