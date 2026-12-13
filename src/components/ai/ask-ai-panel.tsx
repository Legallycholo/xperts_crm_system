"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent, type KeyboardEvent } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowUp, Sparkles } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { askAi } from "@/app/(app)/agents/actions";
import { SUGGESTED_QUESTIONS } from "@/lib/agents/suggestions";
import { parseRange, RANGES } from "@/lib/data/ranges";
import { cn } from "@/lib/utils";
import { haptic } from "@/components/layout/shell-provider";
import { useAi, type AiMessage } from "./ai-provider";

/**
 * Ask AI. Phones: nearly full screen like the Claude app, big composer at the bottom, suggestion chips.
 * Desktop: a side panel. Answers use the selected date range and are logged.
 */
export function AskAiPanel() {
  const { open, closePanel, seed, seedVersion } = useAi();
  const [messages, setMessages] = useState<AiMessage[]>([]);
  const [draft, setDraft] = useState("");
  const nextId = useRef(100);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const range = parseRange(useSearchParams().get("range") ?? undefined);
  const rangeLabel = RANGES.find((r) => r.key === range)!.longLabel.toLowerCase();
  const [pending, startTransition] = useTransition();

  // A past question picked in the menu (or "new question") replaces the conversation.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loading a conversation picked elsewhere
    if (seed) setMessages(seed);
  }, [seed, seedVersion]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, pending]);

  function ask(question: string) {
    const q = question.trim();
    if (!q || pending) return;
    haptic();
    setMessages((m) => [...m, { id: nextId.current++, from: "user", text: q }]);
    setDraft("");
    startTransition(async () => {
      let message: AiMessage;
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
  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      ask(draft);
    }
  }

  return (
    <Sheet open={open} onClose={closePanel} title="Ask AI" variant="full">
      <div className="flex h-full min-h-0 flex-col">
        <div ref={listRef} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 pb-4 md:px-5" aria-live="polite">
          {messages.length === 0 ? (
            <div className="flex min-h-full flex-col justify-end gap-5 pt-6 pb-2">
              <div className="space-y-2">
                <span className="ai-gradient shadow-glow inline-flex size-12 items-center justify-center rounded-2xl text-white">
                  <Sparkles className="size-6" aria-hidden="true" />
                </span>
                <p className="ai-text text-2xl font-bold tracking-tight">What do you want to know?</p>
                <p className="text-sm text-ink-600">I answer from your numbers for the {rangeLabel}, and I only suggest. Nothing changes until a person approves it.</p>
              </div>
              <ul className="flex flex-col gap-2" aria-label="Suggested questions">
                {SUGGESTED_QUESTIONS.map((q, i) => (
                  <li key={q} style={{ animation: `rise 420ms var(--ease-emphasized) ${120 + i * 60}ms both` }}>
                    <button type="button" onClick={() => ask(q)} className="press surface flex w-full items-start gap-2.5 rounded-2xl px-4 py-3 text-left text-sm font-medium text-ink-900 hover:bg-white">
                      <Sparkles className="mt-0.5 size-4 shrink-0 text-ai" aria-hidden="true" />
                      {q}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="space-y-4 pt-2">
              {messages.map((m) => (
                <div key={m.id} className={cn("flex", m.from === "user" ? "justify-end" : "justify-start")} style={{ animation: "rise 320ms var(--ease-emphasized) both" }}>
                  <div
                    className={cn(
                      "max-w-[88%] text-[15px] leading-relaxed whitespace-pre-line",
                      m.from === "user" ? "rounded-3xl rounded-br-lg bg-[linear-gradient(135deg,#2563eb,#4f46e5)] px-4 py-2.5 text-white shadow-[0_8px_20px_-10px_rgb(79_70_229/0.8)]" : "text-ink-900",
                      m.error && "rounded-2xl bg-red-50 px-4 py-2.5 text-red-800",
                    )}
                  >
                    <span className="sr-only">{m.from === "user" ? "You: " : "Assistant: "}</span>
                    {m.text}
                    {m.source && (
                      <span className="mt-2 block">
                        <Badge tone={m.source === "claude" ? "ai" : "neutral"}>{m.source === "claude" ? "Answered by Claude" : "Rule-based answer"}</Badge>
                      </span>
                    )}
                  </div>
                </div>
              ))}
              {pending && (
                <div className="ai-thinking inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm text-ai-ink">
                  <Sparkles className="size-4 animate-pulse" aria-hidden="true" />
                  Looking at your numbers...
                </div>
              )}
            </div>
          )}
        </div>

        <form onSubmit={onSubmit} className="px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:px-4">
          <div className="surface flex items-end gap-2 rounded-3xl p-1.5 pl-4 focus-within:ring-2 focus-within:ring-ai/40">
            <label htmlFor="ask-ai-input" className="sr-only">
              Your question
            </label>
            <textarea
              ref={inputRef}
              id="ask-ai-input"
              value={draft}
              rows={1}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder="Ask about spend, leads or revenue"
              maxLength={500}
              className="max-h-32 min-h-11 flex-1 resize-none bg-transparent py-2.5 text-base text-ink-900 [field-sizing:content] placeholder:text-ink-500 focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Send question"
              disabled={!draft.trim() || pending}
              className="press ai-gradient inline-flex size-10 shrink-0 items-center justify-center rounded-full text-white shadow-glow transition-opacity disabled:opacity-40 disabled:shadow-none"
            >
              <ArrowUp className="size-5" aria-hidden="true" />
            </button>
          </div>
          <p className="mt-1.5 text-center text-[11px] text-ink-500">Every question is logged. AI can be wrong; check the numbers it cites.</p>
        </form>
      </div>
    </Sheet>
  );
}
