export type FlowStep =
  | { type: "wait"; days: number }
  | { type: "email"; subject: string; body: string }
  | { type: "task"; text: string };

export const MAX_STEPS = 20;
export const STEP_LABEL: Record<FlowStep["type"], string> = { wait: "Wait", email: "Send email", task: "Create a task for the team" };

/** Validates untrusted step data (from a form or the database). Returns null when anything is off. */
export function parseSteps(input: unknown): FlowStep[] | null {
  if (!Array.isArray(input) || input.length < 1 || input.length > MAX_STEPS) return null;
  const out: FlowStep[] = [];
  for (const raw of input) {
    if (!raw || typeof raw !== "object") return null;
    const s = raw as Record<string, unknown>;
    if (s.type === "wait") {
      const days = Number(s.days);
      if (!Number.isInteger(days) || days < 1 || days > 365) return null;
      out.push({ type: "wait", days });
    } else if (s.type === "email") {
      const subject = typeof s.subject === "string" ? s.subject.trim() : "";
      const body = typeof s.body === "string" ? s.body.trim() : "";
      if (!subject || subject.length > 200 || !body || body.length > 5000) return null;
      out.push({ type: "email", subject, body });
    } else if (s.type === "task") {
      const text = typeof s.text === "string" ? s.text.trim() : "";
      if (!text || text.length > 500) return null;
      out.push({ type: "task", text });
    } else return null;
  }
  return out;
}

export function describeStep(s: FlowStep): string {
  if (s.type === "wait") return `Wait ${s.days} ${s.days === 1 ? "day" : "days"}`;
  if (s.type === "email") return `Send email: ${s.subject}`;
  return `Task: ${s.text}`;
}
