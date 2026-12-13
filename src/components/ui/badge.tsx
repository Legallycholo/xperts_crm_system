import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const tones = {
  neutral: "bg-slate-100/90 text-ink-600",
  brand: "bg-brand-100/90 text-brand-700",
  good: "bg-green-100/90 text-good",
  bad: "bg-red-100/90 text-red-700",
  warn: "bg-amber-100/90 text-warn",
  ai: "bg-violet-100/90 text-ai-ink",
} as const;

export function Badge({ tone = "neutral", icon, children, className }: { tone?: keyof typeof tones; icon?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-white/70 ring-inset", tones[tone], className)}>
      {icon}
      {children}
    </span>
  );
}

const PLATFORMS = {
  google: { label: "Google", dot: "bg-google" },
  facebook: { label: "Facebook", dot: "bg-meta" },
  stripe: { label: "Stripe", dot: "bg-stripe" },
  manual: { label: "Manual", dot: "bg-ink-500" },
} as const;

/** Small source tag shown next to a number, so people always know where it came from. */
export function PlatformBadge({ platform, className }: { platform: keyof typeof PLATFORMS; className?: string }) {
  const p = PLATFORMS[platform];
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full bg-white/80 px-2 py-0.5 text-xs font-medium text-ink-600 ring-1 ring-line ring-inset", className)}>
      <span className={cn("size-1.5 rounded-full", p.dot)} aria-hidden="true" />
      {p.label}
    </span>
  );
}
