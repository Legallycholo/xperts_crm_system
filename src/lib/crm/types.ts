export type Stage = "lead" | "qualified" | "customer" | "at_risk";
export const STAGES: { value: Stage; label: string }[] = [
  { value: "lead", label: "Lead" },
  { value: "qualified", label: "Qualified" },
  { value: "customer", label: "Customer" },
  { value: "at_risk", label: "At risk" },
];
export const stageLabel = (s: string) => STAGES.find((x) => x.value === s)?.label ?? s;

export type EventType = "ad_click" | "visit" | "email_open" | "inquiry" | "order" | "note";
export const EVENT_TYPES: { value: EventType; label: string }[] = [
  { value: "ad_click", label: "Clicked an ad" },
  { value: "visit", label: "Visited the site" },
  { value: "email_open", label: "Opened an email" },
  { value: "inquiry", label: "Sent an inquiry" },
  { value: "order", label: "Placed an order" },
  { value: "note", label: "Note" },
];

/** A contact as the app uses it. name/email/phone are null for roles that may not see personal details. */
export type CrmContact = {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  /** What the person wrote in the website form. */
  message?: string | null;
  source: string;
  stage: Stage;
  lifetimeValue: number;
  lastActivityAt: string | null;
  createdAt: string;
  adClicks30d: number;
  orders30d: number;
  emailOpens30d: number;
};

export type DealStage = "new" | "qualified" | "proposal" | "won" | "lost";
export const DEAL_STAGES: { value: DealStage; label: string }[] = [
  { value: "new", label: "New" },
  { value: "qualified", label: "Qualified" },
  { value: "proposal", label: "Proposal" },
  { value: "won", label: "Won" },
  { value: "lost", label: "Lost" },
];
