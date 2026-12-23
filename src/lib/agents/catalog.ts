import type { AgentId } from "./types";

export const AGENT_CATALOG: { id: AgentId; name: string; job: string; output: string; automatic: boolean }[] = [
  { id: "budget_advisor", name: "Budget Advisor", job: "Compares cost per result across campaigns and recommends where to move spend.", output: "Ranked increase / reduce list with reasons", automatic: false },
  { id: "ads_analyst", name: "Ads Analyst", job: "Finds wasteful campaigns, high-cost outliers and weak devices or locations.", output: "Prioritized findings with the numbers behind them", automatic: false },
  { id: "anomaly_watcher", name: "Anomaly Watcher", job: "Checks after every sync for sudden drops or spikes in spend, clicks, conversions, revenue or traffic.", output: "In-app alerts", automatic: true },
  { id: "weekly_briefing", name: "Weekly Briefing", job: "Summarizes what changed this week against last week, in plain language.", output: "Short briefing on the AI Agents page", automatic: false },
  { id: "creative_analyst", name: "Creative Analyst", job: "Ranks your Facebook videos by cost per result, and spots the ones people are tired of.", output: "Which videos to copy, refresh or stop", automatic: false },
  { id: "channel_advisor", name: "Channel Advisor", job: "Compares cost per lead between Google and Facebook.", output: "One careful move, never more than 20% of a budget", automatic: false },
  { id: "lead_quality", name: "Lead Quality", job: "Checks which sources bring people who become paying customers.", output: "Sources ranked by how many pay", automatic: false },
  { id: "quarter_planner", name: "Quarter Planner", job: "Uses your past income, season and ad spend to draft the next quarter.", output: "Expected income range and ad budget to discuss", automatic: false },
  { id: "strategist", name: "AI Strategist", job: "Claude reads what all the other agents found and looks for patterns between them.", output: "Up to 5 insights, each number checked against your data", automatic: false },
  { id: "crm_segmenter", name: "CRM Segmenter", job: "Suggests customer segments such as high-value, at-risk or ad-engaged but not yet customers.", output: "One-click Create segment", automatic: false },
];
