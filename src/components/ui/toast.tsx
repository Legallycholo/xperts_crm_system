"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { AlertCircle, CheckCircle2, Info } from "lucide-react";
import { cn } from "@/lib/utils";

type Tone = "success" | "info" | "error";
type Toast = { id: number; text: string; tone: Tone; leaving?: boolean };
type ToastFn = (text: string, tone?: Tone) => void;

const ToastContext = createContext<ToastFn | null>(null);

/** Glass pills that drop from the top, like a status island. Announced to screen readers. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setToasts((all) => all.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
    setTimeout(() => setToasts((all) => all.filter((t) => t.id !== id)), 240);
  }, []);

  const show = useCallback<ToastFn>(
    (text, tone = "success") => {
      const id = nextId.current++;
      setToasts((all) => [...all.slice(-2), { id, text, tone }]);
      setTimeout(() => dismiss(id), tone === "error" ? 6000 : 3200);
    },
    [dismiss],
  );

  const value = useMemo(() => show, [show]);
  return (
    <ToastContext.Provider value={value}>
      {children}
      <div aria-live="polite" role="status" className="pointer-events-none fixed inset-x-0 top-[max(env(safe-area-inset-top),0.75rem)] z-[60] flex flex-col items-center gap-2 px-4">
        {toasts.map((t) => {
          const Icon = t.tone === "success" ? CheckCircle2 : t.tone === "error" ? AlertCircle : Info;
          return (
            <button
              key={t.id}
              type="button"
              data-leaving={t.leaving || undefined}
              onClick={() => dismiss(t.id)}
              className="toast glass-2 pointer-events-auto flex max-w-sm items-center gap-2 rounded-full py-2.5 pr-4 pl-3 text-sm font-medium text-ink-900"
            >
              <Icon className={cn("size-5 shrink-0", t.tone === "success" && "text-good", t.tone === "error" && "text-bad", t.tone === "info" && "text-brand-600")} aria-hidden="true" />
              <span className="text-left">{t.text}</span>
            </button>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

/** Returns a function that shows a toast. Safe to call outside the provider (does nothing there). */
export function useToast(): ToastFn {
  return useContext(ToastContext) ?? noop;
}

function noop() {}
