/** Standard cost categories for a service business. Other names (from imports or older entries) still work. */
export const GOOGLE_ADS = "Google Ads";
export const FACEBOOK_ADS = "Facebook ads";
/** Costs the app reads from the ad account when it is connected, so typed-in bills must not be added on top. */
export const AD_PLATFORM_LABELS = [GOOGLE_ADS, FACEBOOK_ADS];

export const COST_CATEGORIES = [
  "Labor",
  "Chemicals and supplies",
  "Fuel and vehicles",
  "Equipment and repairs",
  "Insurance and licenses",
  "Software and phone",
  GOOGLE_ADS,
  FACEBOOK_ADS,
  "Other marketing",
  "Bank and card fees",
  "Other",
];

const ALIASES: Record<string, string> = {
  payroll: "Labor", wages: "Labor", salaries: "Labor", contractors: "Labor",
  chemicals: "Chemicals and supplies", supplies: "Chemicals and supplies",
  fuel: "Fuel and vehicles", gas: "Fuel and vehicles", vehicle: "Fuel and vehicles", vehicles: "Fuel and vehicles",
  equipment: "Equipment and repairs", repairs: "Equipment and repairs",
  insurance: "Insurance and licenses", licenses: "Insurance and licenses",
  software: "Software and phone", phone: "Software and phone", subscriptions: "Software and phone",
  "google adwords": GOOGLE_ADS, adwords: GOOGLE_ADS,
  "facebook ads": FACEBOOK_ADS, "meta ads": FACEBOOK_ADS, "facebook": FACEBOOK_ADS,
  marketing: "Other marketing",
  "bank fees": "Bank and card fees", "card fees": "Bank and card fees",
};

/** Files spell categories many ways; fold the common ones into the standard list so totals line up. */
export function normalizeCategory(raw: string): string {
  const t = raw.trim();
  const key = t.toLowerCase();
  return COST_CATEGORIES.find((c) => c.toLowerCase() === key) ?? ALIASES[key] ?? t;
}

export const PAYMENT_METHODS = [
  { value: "cash", label: "Cash" },
  { value: "check", label: "Check" },
  { value: "other", label: "Other" },
] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number]["value"];
export const parseMethod = (v: unknown): PaymentMethod => PAYMENT_METHODS.find((m) => m.value === String(v ?? "").trim().toLowerCase())?.value ?? "other";

export const INCOME_LABELS: Record<string, string> = { cash: "Cash", check: "Checks", other: "Other", stripe: "Stripe" };
