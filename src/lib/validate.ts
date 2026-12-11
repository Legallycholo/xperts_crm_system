/** Small input parsers shared by server actions and the CSV importer. They return null when the input is not valid. */

export function parseAmount(value: unknown, max = 1_000_000_000): number | null {
  if (typeof value === "number") return Number.isFinite(value) && value >= 0 && value <= max ? Math.round(value * 100) / 100 : null;
  if (typeof value !== "string") return null;
  const cleaned = value.trim().replace(/[$€£,\s]/g, "");
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return null;
  return parseAmount(Number(cleaned), max);
}

export function parseIsoDate(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const v = value.trim();
  let iso: string | null = null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) iso = v;
  else {
    const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(v);
    if (us) iso = `${us[3]}-${us[1].padStart(2, "0")}-${us[2].padStart(2, "0")}`;
    const compact = /^(\d{4})(\d{2})(\d{2})$/.exec(v);
    if (compact) iso = `${compact[1]}-${compact[2]}-${compact[3]}`;
  }
  if (!iso) return null;
  const d = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso ? iso : null;
}

export function parseCount(value: unknown): number | null {
  const n = parseAmount(value, 1e12);
  return n === null ? null : Math.round(n);
}

export function cleanText(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export const isUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

export const isMonthStart = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-01$/.test(v) && parseIsoDate(v) === v;
