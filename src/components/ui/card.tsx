import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * `surface` (default): near-solid white for data, so numbers stay sharp and long pages scroll smoothly.
 * `glass`: frosted glass for small, important tiles and the sign-in screens.
 */
export function Card({ className, variant = "surface", lift, ...props }: HTMLAttributes<HTMLDivElement> & { variant?: "surface" | "glass"; lift?: boolean }) {
  return <div className={cn("rounded-2xl", variant === "glass" ? "glass-1" : "surface", lift && "lift", className)} {...props} />;
}

export function CardHeader({ title, description, action, className }: { title: string; description?: string; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-start justify-between gap-3 px-4 pt-4 md:px-5 md:pt-5", className)}>
      <div className="min-w-0">
        <h2 className="text-base font-semibold tracking-tight text-ink-900">{title}</h2>
        {description && <p className="mt-0.5 text-sm text-ink-600">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function CardBody({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("p-4 md:p-5", className)} {...props} />;
}
