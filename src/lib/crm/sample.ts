import type { Rule } from "./segments";
import type { CrmContact } from "./types";

/** Illustrative contacts shown until a company adds or imports its own. Reference date is the end of the sample data. */
export const SAMPLE_REF_DATE = new Date("2026-12-10T12:00:00Z");

const c = (id: string, name: string, source: string, stage: CrmContact["stage"], value: number, last: string, extra: Partial<CrmContact> = {}): CrmContact => ({
  id,
  name,
  email: `${name.toLowerCase().replace(/[^a-z]+/g, ".")}@example.com`,
  phone: null,
  source,
  stage,
  lifetimeValue: value,
  lastActivityAt: `${last}T12:00:00Z`,
  createdAt: "2026-06-01T12:00:00Z",
  adClicks30d: 0,
  orders30d: 0,
  emailOpens30d: 0,
  ...extra,
});

export const SAMPLE_CONTACTS: CrmContact[] = [
  c("s1", "Avery Morgan", "google / cpc", "customer", 1840, "2026-12-09", { adClicks30d: 3, orders30d: 1 }),
  c("s2", "Jordan Lee", "google / organic", "qualified", 620, "2026-12-09"),
  c("s3", "Priya Nair", "google / cpc", "lead", 0, "2026-12-08", { adClicks30d: 2, emailOpens30d: 4 }),
  c("s4", "Marcus Webb", "newsletter / email", "customer", 2300, "2026-12-07", { orders30d: 1, emailOpens30d: 5 }),
  c("s5", "Sofia Alvarez", "google / cpc", "at_risk", 960, "2026-10-28"),
  c("s6", "Daniel Okafor", "(direct) / (none)", "qualified", 450, "2026-12-06"),
  c("s7", "Hannah Brooks", "google / cpc", "lead", 0, "2026-12-06", { adClicks30d: 1 }),
  c("s8", "Ethan Park", "partner-site / referral", "customer", 3120, "2026-12-04", { orders30d: 2 }),
  c("s9", "Lena Fischer", "google / organic", "at_risk", 780, "2026-11-02"),
  c("s10", "Omar Haddad", "google / cpc", "qualified", 540, "2026-12-03", { adClicks30d: 1 }),
];

export const SAMPLE_SEGMENTS: { id: string; name: string; description: string; rules: Rule[] }[] = [
  { id: "g1", name: "Clicked an ad, not a customer yet", description: "Ad clicks in the last 30 days, no purchase", rules: [{ field: "ad_clicks_30d", op: "gte", value: 1 }, { field: "stage", op: "neq", value: "customer" }] },
  { id: "g2", name: "High-value customers", description: "Lifetime value above $2,000", rules: [{ field: "stage", op: "eq", value: "customer" }, { field: "lifetime_value", op: "gte", value: 2000 }] },
  { id: "g3", name: "At risk", description: "Quiet for 45+ days", rules: [{ field: "days_since_activity", op: "gt", value: 45 }] },
];
