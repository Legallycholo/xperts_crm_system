import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const tones = {
  neutral: "bg-slate-100 text-ink-600",
  brand: "bg-brand-100 text-brand-700",
  good: "bg-green-100 text-good",
  bad: "bg-red-100 text-red-700",
  warn: "bg-amber-100 text-warn",
} as const;

export function Badge({ tone = "neutral", icon, children, className }: { tone?: keyof typeof tones; icon?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap", tones[tone], className)}>
      {icon}
      {children}
    </span>
  );
}
