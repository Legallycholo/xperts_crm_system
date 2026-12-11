"use client";

import Link from "next/link";
import { useId, type ButtonHTMLAttributes, type ComponentProps } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export const buttonStyles = cva(
  "relative inline-flex shrink-0 items-center justify-center gap-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 disabled:cursor-not-allowed disabled:opacity-50",
  {
    variants: {
      variant: {
        primary: "bg-brand-600 text-white hover:bg-brand-500 active:bg-brand-700",
        secondary: "border border-brand-600 bg-white text-brand-600 hover:bg-brand-50 active:bg-brand-100",
        ghost: "text-brand-600 hover:bg-brand-50 active:bg-brand-100",
        destructive: "bg-bad text-white hover:bg-red-700 active:bg-red-800",
      },
      size: {
        md: "h-11 px-4",
        sm: "h-11 px-3 md:h-9",
        icon: "size-11",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonStyles> & {
    loading?: boolean;
    /** Shown as a tooltip and read by screen readers when the button is disabled. */
    disabledReason?: string;
  };

export function Button({ variant, size, loading, disabledReason, className, children, disabled, type = "button", ...props }: ButtonProps) {
  const reasonId = useId();
  const isDisabled = disabled || loading;
  const button = (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      aria-describedby={disabled && disabledReason ? reasonId : undefined}
      className={cn(buttonStyles({ variant, size }), className)}
      {...props}
    >
      <span className={cn("inline-flex items-center justify-center gap-2", loading && "invisible")}>{children}</span>
      {loading && <Loader2 className="absolute size-4 animate-spin" aria-hidden="true" />}
    </button>
  );
  if (!(disabled && disabledReason)) return button;
  return (
    <span title={disabledReason} className="inline-flex">
      {button}
      <span id={reasonId} className="sr-only">
        {disabledReason}
      </span>
    </span>
  );
}

export function ButtonLink({ variant, size, className, ...props }: ComponentProps<typeof Link> & VariantProps<typeof buttonStyles>) {
  return <Link className={cn(buttonStyles({ variant, size }), className)} {...props} />;
}
