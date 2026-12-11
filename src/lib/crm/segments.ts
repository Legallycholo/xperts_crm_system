import type { CrmContact } from "./types";

export type Field = "stage" | "source" | "lifetime_value" | "days_since_activity" | "days_since_created" | "ad_clicks_30d" | "orders_30d" | "email_opens_30d";
export type Op = "eq" | "neq" | "contains" | "gt" | "gte" | "lt" | "lte";
export type Rule = { field: Field; op: Op; value: string | number };

export const FIELDS: { value: Field; label: string; kind: "text" | "stage" | "number"; unit?: string }[] = [
  { value: "stage", label: "Stage", kind: "stage" },
  { value: "source", label: "Source", kind: "text" },
  { value: "lifetime_value", label: "Lifetime value", kind: "number", unit: "$" },
  { value: "days_since_activity", label: "Days since last activity", kind: "number", unit: "days" },
  { value: "days_since_created", label: "Days since added", kind: "number", unit: "days" },
  { value: "ad_clicks_30d", label: "Ad clicks in the last 30 days", kind: "number" },
  { value: "orders_30d", label: "Orders in the last 30 days", kind: "number" },
  { value: "email_opens_30d", label: "Email opens in the last 30 days", kind: "number" },
];

const TEXT_OPS: Op[] = ["eq", "neq", "contains"];
const NUM_OPS: Op[] = ["eq", "gt", "gte", "lt", "lte"];
export const OP_LABEL: Record<Op, string> = { eq: "is", neq: "is not", contains: "contains", gt: "is more than", gte: "is at least", lt: "is less than", lte: "is at most" };
export const opsFor = (field: Field): Op[] => {
  const kind = FIELDS.find((f) => f.value === field)!.kind;
  return kind === "number" ? NUM_OPS : kind === "stage" ? ["eq", "neq"] : TEXT_OPS;
};

const DAY = 86_400_000;
const daysBetween = (from: string | null, now: Date) => (from === null ? Infinity : Math.floor((now.getTime() - Date.parse(from)) / DAY));

function fieldValue(c: CrmContact, field: Field, now: Date): string | number {
  switch (field) {
    case "stage": return c.stage;
    case "source": return c.source.toLowerCase();
    case "lifetime_value": return c.lifetimeValue;
    case "days_since_activity": return daysBetween(c.lastActivityAt ?? c.createdAt, now);
    case "days_since_created": return daysBetween(c.createdAt, now);
    case "ad_clicks_30d": return c.adClicks30d;
    case "orders_30d": return c.orders30d;
    case "email_opens_30d": return c.emailOpens30d;
  }
}

export function matchesRule(c: CrmContact, rule: Rule, now: Date): boolean {
  const actual = fieldValue(c, rule.field, now);
  const expected = typeof rule.value === "string" ? rule.value.toLowerCase() : rule.value;
  switch (rule.op) {
    case "eq": return actual === expected;
    case "neq": return actual !== expected;
    case "contains": return String(actual).includes(String(expected));
    case "gt": return Number(actual) > Number(expected);
    case "gte": return Number(actual) >= Number(expected);
    case "lt": return Number(actual) < Number(expected);
    case "lte": return Number(actual) <= Number(expected);
  }
}

/** All rules must match. */
export const matchesSegment = (c: CrmContact, rules: Rule[], now: Date) => rules.every((r) => matchesRule(c, r, now));
export const segmentMembers = (contacts: CrmContact[], rules: Rule[], now: Date) => contacts.filter((c) => matchesSegment(c, rules, now));

/** Rules come from the database or a form, so check every field before trusting them. */
export function parseRules(input: unknown): Rule[] | null {
  if (!Array.isArray(input) || input.length === 0 || input.length > 10) return null;
  const out: Rule[] = [];
  for (const raw of input) {
    if (typeof raw !== "object" || raw === null) return null;
    const { field, op, value } = raw as Record<string, unknown>;
    const def = FIELDS.find((f) => f.value === field);
    if (!def || typeof op !== "string" || !opsFor(def.value).includes(op as Op)) return null;
    if (def.kind === "number") {
      const n = typeof value === "number" ? value : Number(value);
      if (!Number.isFinite(n) || n < 0 || n > 1e12) return null;
      out.push({ field: def.value, op: op as Op, value: n });
    } else {
      if (typeof value !== "string" || value.trim() === "" || value.length > 200) return null;
      if (def.kind === "stage" && !["lead", "qualified", "customer", "at_risk"].includes(value)) return null;
      out.push({ field: def.value, op: op as Op, value: value.trim() });
    }
  }
  return out;
}

export function describeRules(rules: Rule[]): string {
  return rules
    .map((r) => {
      const def = FIELDS.find((f) => f.value === r.field)!;
      const v = def.kind === "stage" ? String(r.value).replace("_", " ") : def.unit === "$" ? `$${Number(r.value).toLocaleString("en-US")}` : String(r.value);
      return `${def.label} ${OP_LABEL[r.op]} ${v}`;
    })
    .join(" and ");
}
