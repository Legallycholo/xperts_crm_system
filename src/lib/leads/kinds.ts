export type LeadKind = "ad_call" | "site_call" | "form" | "purchase" | "other";

export const LEAD_KINDS: { value: LeadKind; label: string }[] = [
  { value: "ad_call", label: "Call from an ad" },
  { value: "site_call", label: "Call from the website" },
  { value: "form", label: "Website form" },
  { value: "purchase", label: "Purchase" },
  { value: "other", label: "Something else" },
];
export const kindLabel = (kind: string) => LEAD_KINDS.find((k) => k.value === kind)?.label ?? "Something else";
export const isLeadKind = (v: unknown): v is LeadKind => LEAD_KINDS.some((k) => k.value === v);
