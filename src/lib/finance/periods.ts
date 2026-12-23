/** Calendar months, quarters and years as plain ISO dates (inclusive). No clocks here: "today" is always passed in. */

export type PeriodKind = "month" | "quarter" | "year";
export type DateSpan = { start: string; end: string };
export type Period = DateSpan & { kind: PeriodKind; key: string; label: string };

const DAY_MS = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const ms = (day: string) => Date.parse(`${day}T00:00:00Z`);
export const addDays = (day: string, n: number) => iso(ms(day) + n * DAY_MS);
/** Days in a span, counting both ends. */
export const spanDays = (s: DateSpan) => Math.round((ms(s.end) - ms(s.start)) / DAY_MS) + 1;

const SIZE: Record<PeriodKind, number> = { month: 1, quarter: 3, year: 12 };

/** The calendar date right now in a time zone, so an evening payment lands on the right day. */
export function todayIn(timeZone: string, now = new Date()): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

export function isTimeZone(value: unknown): value is string {
  if (typeof value !== "string" || !value || value.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/** The period of `kind` that contains the given month (monthIndex counts months since year 0). */
function build(kind: PeriodKind, monthIndex: number): Period {
  const size = SIZE[kind];
  const first = Math.floor(monthIndex / size) * size;
  const year = Math.floor(first / 12);
  const m = first % 12;
  const start = iso(Date.UTC(year, m, 1));
  const end = iso(Date.UTC(year, m + size, 0));
  if (kind === "year") return { kind, key: String(year), start, end, label: String(year) };
  if (kind === "quarter") return { kind, key: `${year}-Q${m / 3 + 1}`, start, end, label: `Q${m / 3 + 1} ${year}` };
  return { kind, key: start.slice(0, 7), start, end, label: new Date(ms(start)).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" }) };
}

const monthIndexOf = (day: string) => Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7)) - 1;

export const periodContaining = (kind: PeriodKind, day: string) => build(kind, monthIndexOf(day));
export const shiftPeriod = (p: Period, by: number) => build(p.kind, monthIndexOf(p.start) + by * SIZE[p.kind]);
export const lastYear = (p: Period) => build(p.kind, monthIndexOf(p.start) - 12);

/** Reads "2026-12", "2026-Q4" or "2026" from the address bar. Anything else, or a future period, means the current month. */
export function parsePeriod(value: string | undefined, today: string): Period {
  const current = periodContaining("month", today);
  const match = /^(20\d{2})(?:-(?:Q([1-4])|(0[1-9]|1[0-2])))?$/.exec(value ?? "");
  if (!match) return current;
  const [, year, quarter, month] = match;
  const kind: PeriodKind = quarter ? "quarter" : month ? "month" : "year";
  const p = build(kind, Number(year) * 12 + (quarter ? (Number(quarter) - 1) * 3 : month ? Number(month) - 1 : 0));
  return p.start > today ? current : p;
}

export const isRunning = (p: Period, today: string) => p.start <= today && today < p.end;

/** What to count: the whole period, or up to today while it is still running. */
export const spanSoFar = (p: Period, today: string): DateSpan => ({ start: p.start, end: isRunning(p, today) ? today : p.end });

/** The same stretch of another period: 23 days of December are compared with 23 days of November, not all of it. */
export function matchingSpan(p: Period, other: Period, today: string): DateSpan {
  if (!isRunning(p, today)) return { start: other.start, end: other.end };
  const end = addDays(other.start, spanDays(spanSoFar(p, today)) - 1);
  return { start: other.start, end: end < other.end ? end : other.end };
}

/** First days of the months from `count - 1` months before the given day up to that day's month. */
export function monthsBack(day: string, count: number): string[] {
  const last = monthIndexOf(day);
  return Array.from({ length: count }, (_, i) => build("month", last - (count - 1 - i)).start);
}
