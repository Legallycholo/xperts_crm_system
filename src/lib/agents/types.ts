export type AgentId = "budget_advisor" | "ads_analyst" | "anomaly_watcher" | "weekly_briefing" | "crm_segmenter" | "creative_analyst" | "channel_advisor" | "quarter_planner" | "lead_quality" | "strategist";

export type FindingKind = "increase" | "hold" | "reduce" | "finding" | "segment" | "briefing" | "plan";

/** One thing an agent wants a person to look at. Every finding carries the figures it is based on. */
export type Finding = {
  kind: FindingKind;
  subject: string;
  body: string;
  figures: Record<string, string | number>;
};

export type AlertDraft = {
  dedupeKey: string;
  severity: "info" | "warning" | "critical";
  title: string;
  body: string;
  metric: string;
  dataDate: string;
};
