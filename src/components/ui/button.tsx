"use client";

import Link from "next/link";
import { useId, type ButtonHTMLAttributes, type ComponentProps } from "react";
import type { VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { buttonStyles } from "./button-styles";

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
      <span className={cn("inline-flex items-center justify-center gap-2", loading && "opacity-0")}>{children}</span>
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
