"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { Send, Sparkles } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { askAi } from "@/app/(app)/agents/actions";
import { SUGGESTED_QUESTIONS } from "@/lib/agents/suggestions";
import { parseRange } from "@/lib/data/ranges";
import { useAi } from "./ai-provider";

type Message = { id: number; from: "user" | "assistant"; text: string; source?: "claude" | "rules"; error?: boolean };

export function AskAiPanel() {
  const { open, closePanel } = useAi();
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const nextId = useRef(1);
  const range = parseRange(useSearchParams().get("range") ?? undefined);
  const [pending, startTransition] = useTransition();

  function ask(question: string) {
    const q = question.trim();
    if (!q || pending) return;
    setMessages((m) => [...m, { id: nextId.current++, from: "user", text: q }]);
    setDraft("");
    startTransition(async () => {
      let message: Message;
      try {
        const res = await askAi(q, range);
        message = "error" in res ? { id: nextId.current++, from: "assistant", text: res.error, error: true } : { id: nextId.current++, from: "assistant", text: res.answer, source: res.source };
      } catch {
        message = { id: nextId.current++, from: "assistant", text: "Something went wrong. Please try again.", error: true };
      }
      setMessages((m) => [...m, message]);
    });
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    ask(draft);
  }

  return (
    <Sheet open={open} onClose={closePanel} title="Ask AI" panel>
      <div className="flex min-h-[55dvh] flex-col md:h-full md:min-h-0">
        <div className="flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
          <p className="text-xs text-ink-600">Answers use your numbers for the selected date range. Every question is logged.</p>
          {messages.length === 0 && (
            <div className="space-y-3">
              <p className="text-sm text-ink-600">Ask about spend, returns and budgets. Try one of these:</p>
              <div className="flex flex-col items-stretch gap-2">
                {SUGGESTED_QUESTIONS.map((q) => (
                  <Button key={q} variant="secondary" className="justify-start whitespace-normal text-left" onClick={() => ask(q)}>
                    <Sparkles className="size-4 shrink-0" aria-hidden="true" />
                    {q}
                  </Button>
                ))}
              </div>
            </div>
          )}
          {messages.map((m) => (
            <div key={m.id} className={m.from === "user" ? "ml-8 rounded-lg bg-brand-600 px-3 py-2 text-sm text-white" : "mr-8 rounded-lg bg-brand-50 px-3 py-2 text-sm whitespace-pre-line text-ink-900"}>
              <span className="sr-only">{m.from === "user" ? "You: " : "Assistant: "}</span>
              {m.text}
              {m.source && (
                <span className="mt-2 block">
                  <Badge tone={m.source === "claude" ? "brand" : "neutral"}>{m.source === "claude" ? "Answered by Claude" : "Rule-based answer"}</Badge>
                </span>
              )}
            </div>
          ))}
          {pending && <p className="mr-8 rounded-lg bg-brand-50 px-3 py-2 text-sm text-ink-600">Looking at your numbers...</p>}
        </div>
        <form onSubmit={onSubmit} className="flex gap-2 border-t border-line p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <label htmlFor="ask-ai-input" className="sr-only">
            Your question
          </label>
          <input
            id="ask-ai-input"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Ask a question" maxLength={500}
            className="h-11 min-w-0 flex-1 rounded-lg border border-line px-3 text-base text-ink-900 placeholder:text-ink-500 focus:border-brand-600"
          />
          <Button type="submit" size="icon" aria-label="Send question" disabled={!draft.trim() || pending}>
            <Send className="size-4" aria-hidden="true" />
          </Button>
        </form>
      </div>
    </Sheet>
  );
}
