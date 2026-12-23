/** Turning Stripe balance transactions into rows for public.payments. Pure, so it can be tested on recorded examples. */

export type StripeSource = {
  id: string;
  object: string;
  /** Refunds and disputes point back at the charge they belong to. */
  charge?: string | { id: string } | null;
  customer?: string | { id: string } | null;
  receipt_email?: string | null;
  billing_details?: { email?: string | null; phone?: string | null } | null;
};

export type BalanceTransaction = {
  id: string;
  type: string;
  reporting_category?: string;
  amount: number;
  fee: number;
  net: number;
  currency: string;
  created: number;
  source: string | StripeSource | null;
};

export type PaymentKind = "payment" | "refund" | "dispute" | "adjustment" | "fee";
export type PaymentRow = {
  stripe_id: string;
  charge_id: string | null;
  customer_id: string | null;
  kind: PaymentKind;
  amount: number;
  fee: number;
  net: number;
  currency: string;
  livemode: boolean;
  paid_at: string;
};
/** Used to find the contact, then thrown away: never stored with the payment. */
export type PayerHint = { email: string | null; phone: string | null };

const KINDS: Record<string, PaymentKind> = {
  charge: "payment",
  payment: "payment",
  refund: "refund",
  payment_refund: "refund",
  payment_failure_refund: "refund",
  payment_reversal: "refund",
  refund_failure: "refund",
  adjustment: "adjustment",
  stripe_fee: "fee",
  stripe_fx_fee: "fee",
  tax_fee: "fee",
};

/** Payouts, transfers, top-ups, loans and reserves only move money that was already counted, so they return null. */
export function kindOf(t: Pick<BalanceTransaction, "type" | "reporting_category">): PaymentKind | null {
  const kind = KINDS[t.type] ?? null;
  return kind === "adjustment" && t.reporting_category?.startsWith("dispute") ? "dispute" : kind;
}

const ZERO_DECIMAL = new Set(["bif", "clp", "djf", "gnf", "jpy", "kmf", "krw", "mga", "pyg", "rwf", "ugx", "vnd", "vuv", "xaf", "xof", "xpf"]);
const money = (minor: number, currency: string) => (ZERO_DECIMAL.has(currency) ? minor : Math.round(minor) / 100);
const idOf = (v: string | { id: string } | null | undefined) => (typeof v === "string" ? v : (v?.id ?? null));

export function toPayment(t: BalanceTransaction, livemode: boolean): { row: PaymentRow; hint: PayerHint } | null {
  const kind = kindOf(t);
  if (!kind) return null;
  const source = typeof t.source === "object" ? t.source : null;
  const isCharge = kind === "payment";
  const currency = t.currency.toLowerCase();
  return {
    row: {
      stripe_id: t.id,
      charge_id: isCharge ? idOf(t.source) : idOf(source?.charge),
      customer_id: idOf(source?.customer),
      kind,
      amount: money(t.amount, currency),
      fee: money(t.fee, currency),
      net: money(t.net, currency),
      currency,
      livemode,
      paid_at: new Date(t.created * 1000).toISOString(),
    },
    hint: {
      email: (source?.billing_details?.email ?? source?.receipt_email)?.trim().toLowerCase() || null,
      phone: phoneKey(source?.billing_details?.phone),
    },
  };
}

/** The last ten digits, so "+1 (555) 010-2030" and "555-010-2030" are the same phone. */
export function phoneKey(raw: string | null | undefined): string | null {
  const digits = (raw ?? "").replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : null;
}

export type ContactLookup = { byEmail: Map<string, string>; byPhone: Map<string, string | null>; byCustomer: Map<string, string>; byCharge: Map<string, string> };

export function buildLookup(people: { contact_id: string; email: string | null; phone: string | null }[], linked: { contact_id: string | null; customer_id: string | null; charge_id: string | null }[]): ContactLookup {
  const l: ContactLookup = { byEmail: new Map(), byPhone: new Map(), byCustomer: new Map(), byCharge: new Map() };
  for (const p of people) {
    if (p.email) l.byEmail.set(p.email.toLowerCase(), p.contact_id);
    const phone = phoneKey(p.phone);
    // Two people on one phone number: no guess is better than a wrong one.
    if (phone) l.byPhone.set(phone, l.byPhone.has(phone) && l.byPhone.get(phone) !== p.contact_id ? null : p.contact_id);
  }
  for (const x of linked) {
    if (!x.contact_id) continue;
    if (x.customer_id) l.byCustomer.set(x.customer_id, x.contact_id);
    if (x.charge_id) l.byCharge.set(x.charge_id, x.contact_id);
  }
  return l;
}

export function matchContact(row: PaymentRow, hint: PayerHint, l: ContactLookup): string | null {
  return (
    (row.charge_id && l.byCharge.get(row.charge_id)) ||
    (row.customer_id && l.byCustomer.get(row.customer_id)) ||
    (hint.email && l.byEmail.get(hint.email)) ||
    (hint.phone && l.byPhone.get(hint.phone)) ||
    null
  );
}
