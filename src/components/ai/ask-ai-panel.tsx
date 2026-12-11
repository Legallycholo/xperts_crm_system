"use client";

import { useRef, useState, type FormEvent } from "react";
import { Send, Sparkles } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { answerFor, SUGGESTED_QUESTIONS } from "@/lib/ai-answers";
import { useAi } from "./ai-provider";

type Message = { id: number; from: "user" | "assistant"; text: string };

export function AskAiPanel() {
  const { open, closePanel } = useAi();
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const nextId = useRef(1);

  function ask(question: string) {
    const q = question.trim();
    if (!q) return;
    setMessages((m) => [...m, { id: nextId.current++, from: "user", text: q }, { id: nextId.current++, from: "assistant", text: answerFor(q) }]);
    setDraft("");
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    ask(draft);
  }

  return (
    <Sheet open={open} onClose={closePanel} title="Ask AI" panel>
      <div className="flex min-h-[55dvh] flex-col md:h-full md:min-h-0">
        <div className="flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
          <Badge tone="warn">Preview: canned answers from sample data</Badge>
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
            </div>
          ))}
        </div>
        <form onSubmit={onSubmit} className="flex gap-2 border-t border-line p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <label htmlFor="ask-ai-input" className="sr-only">
            Your question
          </label>
          <input
            id="ask-ai-input"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Ask a question"
            className="h-11 min-w-0 flex-1 rounded-lg border border-line px-3 text-base text-ink-900 placeholder:text-ink-500 focus:border-brand-600"
          />
          <Button type="submit" size="icon" aria-label="Send question" disabled={!draft.trim()}>
            <Send className="size-4" aria-hidden="true" />
          </Button>
        </form>
      </div>
    </Sheet>
  );
}
