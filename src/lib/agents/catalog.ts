import type { AgentId } from "./types";

export const AGENT_CATALOG: { id: AgentId; name: string; job: string; output: string; automatic: boolean }[] = [
  { id: "budget_advisor", name: "Budget Advisor", job: "Compares cost per result across campaigns and recommends where to move spend.", output: "Ranked increase / reduce list with reasons", automatic: false },
  { id: "ads_analyst", name: "Ads Analyst", job: "Finds wasteful campaigns, high-cost outliers and weak devices or locations.", output: "Prioritized findings with the numbers behind them", automatic: false },
  { id: "anomaly_watcher", name: "Anomaly Watcher", job: "Checks after every sync for sudden drops or spikes in spend, clicks, conversions, revenue or traffic.", output: "In-app alerts", automatic: true },
  { id: "weekly_briefing", name: "Weekly Briefing", job: "Summarizes what changed this week against last week, in plain language.", output: "Short briefing on the AI Agents page", automatic: false },
  { id: "crm_segmenter", name: "CRM Segmenter", job: "Suggests customer segments such as high-value, at-risk or ad-engaged but not yet customers.", output: "One-click Create segment", automatic: false },
];
