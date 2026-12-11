export type RangeKey = "7d" | "30d" | "90d" | "ytd";

export const RANGES: { key: RangeKey; label: string; longLabel: string }[] = [
  { key: "7d", label: "7D", longLabel: "Last 7 days" },
  { key: "30d", label: "30D", longLabel: "Last 30 days" },
  { key: "90d", label: "90D", longLabel: "Last 90 days" },
  { key: "ytd", label: "YTD", longLabel: "Year to date" },
];

export function parseRange(value: string | undefined): RangeKey {
  return RANGES.some((r) => r.key === value) ? (value as RangeKey) : "30d";
}
