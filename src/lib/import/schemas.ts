import { normalizeCategory, parseMethod } from "../finance/categories";
import { parseAmount, parseIsoDate } from "../validate";
import { normalizeHeader, parseCsv } from "./csv";

export type ImportKind = "ads_campaigns" | "ads_devices" | "ads_locations" | "analytics_daily" | "analytics_sources" | "analytics_pages" | "expenses" | "revenue" | "contacts";

export type ParseResult<T> = { rows: T[]; skipped: number; errors: string[]; missing: string[] };

type FieldDef = { key: string; label: string; aliases: string[]; required?: boolean; parse: (raw: string) => unknown | null; fallback?: unknown };

const MAX_ROWS = 50_000;

/** Lenient number: "$1,234.50", "1 234", "--" (Google's empty marker) and "< 10" all work. */
function num(raw: string): number | null {
  const t = raw.trim();
  if (t === "" || t === "--" || t.startsWith("<")) return 0;
  return parseAmount(t.replace(/%$/, ""), 1e12);
}
const int = (raw: string) => {
  const n = num(raw);
  return n === null ? null : Math.round(n);
};
const text = (raw: string) => (raw.trim() === "" ? null : raw.trim());

function date(raw: string): string | null {
  const direct = parseIsoDate(raw);
  if (direct) return direct;
  const long = /^(?:[A-Za-z]+,\s*)?([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})$/.exec(raw.trim());
  if (long) {
    const ms = Date.parse(`${long[1]} ${long[2]}, ${long[3]} UTC`);
    if (!Number.isNaN(ms)) return new Date(ms).toISOString().slice(0, 10);
  }
  return null;
}

const STAGE_MAP: Record<string, string> = { lead: "lead", qualified: "qualified", customer: "customer", client: "customer", atrisk: "at_risk" };
const stage = (raw: string): string | null => {
  const t = raw.trim().toLowerCase().replace(/[^a-z]/g, "");
  return t === "" ? "lead" : (STAGE_MAP[t] ?? null);
};
const email = (raw: string): string | null => {
  const t = raw.trim().toLowerCase();
  return t === "" ? "" : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t) && t.length <= 320 ? t : null;
};

const DATE_ALIASES = ["day", "date", "stat_date", "statdate"];

type Spec = { fields: FieldDef[]; keyOf: (r: Record<string, unknown>) => string; sum: string[]; table: string; hint: string };

const f = (key: string, label: string, aliases: string[], parse: FieldDef["parse"], extra: Partial<FieldDef> = {}): FieldDef => ({ key, label, aliases, parse, ...extra });

const SPECS: Record<ImportKind, Spec> = {
  ads_campaigns: {
    table: "Google Ads campaign report",
    hint: "One row per campaign per day. Columns: Day, Campaign, Impressions, Clicks, Cost, Conversions, Conv. value. Optional: Campaign type.",
    fields: [
      f("date", "Day", DATE_ALIASES, date, { required: true }),
      f("campaign", "Campaign", ["campaign", "campaignname"], text, { required: true }),
      f("type", "Campaign type", ["campaigntype", "type", "advertisingchanneltype"], text, { fallback: "Other" }),
      f("impressions", "Impressions", ["impressions", "impr"], int, { fallback: 0 }),
      f("clicks", "Clicks", ["clicks"], int, { fallback: 0 }),
      f("spend", "Cost", ["cost", "spend", "costusd"], num, { required: true }),
      f("conversions", "Conversions", ["conversions", "allconv", "allconversions"], num, { fallback: 0 }),
      f("value", "Conv. value", ["convvalue", "conversionvalue", "conversionsvalue", "allconvvalue", "revenue"], num, { fallback: 0 }),
    ],
    keyOf: (r) => `${r.date}|${String(r.campaign).toLowerCase()}`,
    sum: ["impressions", "clicks", "spend", "conversions", "value"],
  },
  ads_devices: {
    table: "Google Ads device report",
    hint: "One row per device per day. Columns: Day, Device, Cost, Clicks, Conversions.",
    fields: [
      f("date", "Day", DATE_ALIASES, date, { required: true }),
      f("label", "Device", ["device", "devices"], text, { required: true }),
      f("spend", "Cost", ["cost", "spend"], num, { fallback: 0 }),
      f("clicks", "Clicks", ["clicks"], int, { fallback: 0 }),
      f("conversions", "Conversions", ["conversions", "allconv"], num, { fallback: 0 }),
    ],
    keyOf: (r) => `${r.date}|${String(r.label).toLowerCase()}`,
    sum: ["spend", "clicks", "conversions"],
  },
  ads_locations: {
    table: "Google Ads location report",
    hint: "One row per location per day. Columns: Day, Location (or Region/State), Cost, Clicks, Conversions.",
    fields: [
      f("date", "Day", DATE_ALIASES, date, { required: true }),
      f("label", "Location", ["location", "region", "state", "country", "geotargetstate", "geotargetregion"], text, { required: true }),
      f("spend", "Cost", ["cost", "spend"], num, { fallback: 0 }),
      f("clicks", "Clicks", ["clicks"], int, { fallback: 0 }),
      f("conversions", "Conversions", ["conversions", "allconv"], num, { fallback: 0 }),
    ],
    keyOf: (r) => `${r.date}|${String(r.label).toLowerCase()}`,
    sum: ["spend", "clicks", "conversions"],
  },
  analytics_daily: {
    table: "Google Analytics daily totals",
    hint: "One row per day. Columns: Date, Sessions, Total users, Engaged sessions, Key events (or Conversions).",
    fields: [
      f("date", "Date", DATE_ALIASES, date, { required: true }),
      f("sessions", "Sessions", ["sessions"], int, { required: true }),
      f("users", "Total users", ["totalusers", "users", "activeusers"], int, { fallback: 0 }),
      f("engaged", "Engaged sessions", ["engagedsessions"], int, { fallback: 0 }),
      f("conversions", "Key events", ["keyevents", "conversions", "eventcount"], num, { fallback: 0 }),
    ],
    keyOf: (r) => String(r.date),
    sum: ["sessions", "users", "engaged", "conversions"],
  },
  analytics_sources: {
    table: "Google Analytics traffic sources",
    hint: "One row per source per day. Columns: Date, Session source / medium, Sessions, Key events (or Conversions).",
    fields: [
      f("date", "Date", DATE_ALIASES, date, { required: true }),
      f("label", "Session source / medium", ["sessionsourcemedium", "sourcemedium", "source", "sessionsourcemediumdimension"], text, { required: true }),
      f("sessions", "Sessions", ["sessions"], int, { required: true }),
      f("conversions", "Key events", ["keyevents", "conversions"], num, { fallback: 0 }),
    ],
    keyOf: (r) => `${r.date}|${String(r.label).toLowerCase()}`,
    sum: ["sessions", "conversions"],
  },
  analytics_pages: {
    table: "Google Analytics landing pages",
    hint: "One row per landing page per day. Columns: Date, Landing page, Sessions, Key events (or Conversions).",
    fields: [
      f("date", "Date", DATE_ALIASES, date, { required: true }),
      f("label", "Landing page", ["landingpage", "landingpagequerystring", "page", "pagepath"], text, { required: true }),
      f("sessions", "Sessions", ["sessions"], int, { required: true }),
      f("conversions", "Key events", ["keyevents", "conversions"], num, { fallback: 0 }),
    ],
    keyOf: (r) => `${r.date}|${String(r.label).toLowerCase()}`,
    sum: ["sessions", "conversions"],
  },
  expenses: {
    table: "Expenses",
    hint: "One row per expense. Columns: Date, Category, Amount. Optional: Vendor, Note.",
    fields: [
      f("date", "Date", DATE_ALIASES, date, { required: true }),
      f("category", "Category", ["category", "type", "account"], (raw) => (raw.trim() === "" ? null : normalizeCategory(raw)), { required: true }),
      f("vendor", "Vendor", ["vendor", "supplier", "payee", "name"], text, { fallback: "" }),
      f("amount", "Amount", ["amount", "total", "cost"], num, { required: true }),
      f("note", "Note", ["note", "notes", "memo", "description"], text, { fallback: null }),
    ],
    keyOf: () => "",
    sum: [],
  },
  contacts: {
    table: "Contacts",
    hint: "One row per person. Columns: Name, Email. Optional: Phone, Source, Stage (Lead, Qualified, Customer, At risk), Lifetime value.",
    fields: [
      f("name", "Name", ["name", "fullname", "contact", "contactname"], text, { required: true }),
      f("email", "Email", ["email", "emailaddress"], email, { fallback: "" }),
      f("phone", "Phone", ["phone", "phonenumber", "mobile"], text, { fallback: "" }),
      f("source", "Source", ["source", "sourcemedium", "channel", "leadsource"], text, { fallback: "(direct) / (none)" }),
      f("stage", "Stage", ["stage", "status", "lifecyclestage"], stage, { fallback: "lead" }),
      f("value", "Lifetime value", ["lifetimevalue", "ltv", "value", "totalspent"], num, { fallback: 0 }),
    ],
    keyOf: () => "",
    sum: [],
  },
  revenue: {
    table: "Revenue",
    hint: "One row per sale or payment. Columns: Date, Amount. Optional: Source, Method (cash, check or other), Note. Leave out anything paid through Stripe: it is counted from Stripe.",
    fields: [
      f("date", "Date", DATE_ALIASES, date, { required: true }),
      f("source", "Source", ["source", "channel", "customer", "name"], text, { fallback: "" }),
      f("method", "Method", ["method", "paymentmethod", "paidby", "paymenttype"], parseMethod, { fallback: "other" }),
      f("amount", "Amount", ["amount", "total", "revenue"], num, { required: true }),
      f("note", "Note", ["note", "notes", "memo", "description"], text, { fallback: null }),
    ],
    keyOf: () => "",
    sum: [],
  },
};

export const IMPORT_KINDS = (Object.keys(SPECS) as ImportKind[]).map((kind) => ({ kind, label: SPECS[kind].table, hint: SPECS[kind].hint }));

export function isImportKind(v: unknown): v is ImportKind {
  return typeof v === "string" && v in SPECS;
}

/** Parse CSV text for one import kind. Rows that repeat a day + dimension are summed so an upsert never sees a key twice. */
export function parseImport(kind: ImportKind, csv: string): ParseResult<Record<string, unknown>> {
  const spec = SPECS[kind];
  const grid = parseCsv(csv);

  // The header row is the first of the top 20 rows that contains every required column.
  let headerIndex = -1;
  let columns: Record<string, number> = {};
  for (let i = 0; i < Math.min(grid.length, 20); i++) {
    const normalized = grid[i].map(normalizeHeader);
    const found: Record<string, number> = {};
    for (const field of spec.fields) {
      const at = normalized.findIndex((h) => field.aliases.includes(h));
      if (at >= 0) found[field.key] = at;
    }
    if (spec.fields.filter((x) => x.required).every((x) => x.key in found)) {
      headerIndex = i;
      columns = found;
      break;
    }
  }
  if (headerIndex === -1) {
    const normalizedFirst = (grid[0] ?? []).map(normalizeHeader);
    const missing = spec.fields.filter((x) => x.required && !normalizedFirst.some((h) => x.aliases.includes(h))).map((x) => x.label);
    return { rows: [], skipped: 0, errors: [], missing: missing.length ? missing : spec.fields.filter((x) => x.required).map((x) => x.label) };
  }

  const errors: string[] = [];
  let skipped = 0;
  const merged = new Map<string, Record<string, unknown>>();
  const plain: Record<string, unknown>[] = [];

  const data = grid.slice(headerIndex + 1);
  if (data.length > MAX_ROWS) return { rows: [], skipped: 0, errors: [`That file has more than ${MAX_ROWS.toLocaleString("en-US")} rows. Split it into smaller files.`], missing: [] };

  data.forEach((cells, i) => {
    const first = (cells[0] ?? "").trim().toLowerCase();
    if (first.startsWith("total") || first === "--") return; // report summary lines
    const row: Record<string, unknown> = {};
    for (const field of spec.fields) {
      const at = columns[field.key];
      const raw = at === undefined ? "" : (cells[at] ?? "");
      const parsed = at === undefined ? null : field.parse(raw);
      if (parsed === null || parsed === undefined) {
        if (field.required) {
          skipped++;
          if (errors.length < 5) errors.push(`Row ${headerIndex + i + 2}: "${field.label}" is missing or not valid (${raw.trim() || "empty"}).`);
          return;
        }
        row[field.key] = field.fallback ?? null;
      } else row[field.key] = parsed;
    }
    if (spec.sum.length === 0) {
      plain.push(row);
      return;
    }
    const key = spec.keyOf(row);
    const existing = merged.get(key);
    if (existing) for (const k of spec.sum) existing[k] = Number(existing[k]) + Number(row[k]);
    else merged.set(key, row);
  });

  return { rows: spec.sum.length === 0 ? plain : [...merged.values()], skipped, errors, missing: [] };
}
