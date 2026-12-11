import type { Totals } from "../metrics";

/** One day of ad results. `day` is an index into the dataset (0 = startDate). */
export type DayRow = Totals & { day: number };

export type Campaign = { id: string; name: string; type: string };

/** A per-day row for a labelled breakdown (traffic source, landing page). */
export type LabelDay = { day: number; label: string; sessions: number; conversions: number };
/** A per-day row for an ad breakdown (device, location). */
export type SplitDay = { day: number; label: string; spend: number; clicks: number; conversions: number };

export type BudgetLine = { id: string; campaignId: string | null; label: string; amount: number };
export type ExpenseLine = { id: string; date: string; category: string; vendor: string; amount: number };

/**
 * Everything the dashboards read. Built either from the sample generator or from the
 * database; all the maths in compute.ts is pure functions of this object.
 */
export type Dataset = {
  isSample: boolean;
  /** ISO date (YYYY-MM-DD) of day index 0. */
  startDate: string;
  totalDays: number;
  campaigns: Campaign[];
  rowsByCampaign: Record<string, DayRow[]>;
  analytics: { sessions: number[]; users: number[]; engaged: number[]; conversions: number[] };
  sourceRows: LabelDay[];
  pageRows: LabelDay[];
  deviceRows: SplitDay[];
  locationRows: SplitDay[];
  /** Budgets for the month of the last data day. */
  budgets: BudgetLine[];
  /** Expenses (non-ad spend) dated in the month of the last data day. */
  monthExpenses: ExpenseLine[];
  hasAds: boolean;
  hasAnalytics: boolean;
};

export type Window = { start: number; end: number };
export type SeriesPoint = { label: string; spend: number; revenue: number; clicks: number; sessions: number };
export type BreakdownRow = { label: string; sessions: number; conversions: number; share: number };
export type SplitRow = { label: string; spend: number; clicks: number; conversions: number };
export type BudgetRow = { id: string; campaignId: string | null; label: string; budget: number; spent: number; projected: number };
export type MonthInfo = { label: string; start: string; daysElapsed: number; daysInMonth: number };
export type CampaignSummary = { campaign: Campaign; current: Totals; previous: Totals | null };
