import { cva } from "class-variance-authority";

// Not in button.tsx: that file is client-only, and server components also style plain links as buttons.
export const buttonStyles = cva(
  "press relative inline-flex shrink-0 items-center justify-center gap-2 rounded-xl text-sm font-medium whitespace-nowrap transition-[background-color,box-shadow,color,transform] duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100",
  {
    variants: {
      variant: {
        primary:
          "bg-[linear-gradient(180deg,#2563eb,#1d4ed8)] text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.25),0_6px_16px_-6px_rgb(29_78_216/0.6)] hover:bg-[linear-gradient(180deg,#3b82f6,#2563eb)] active:bg-brand-700",
        secondary: "border border-brand-600/70 bg-white/80 text-brand-700 shadow-[inset_0_1px_0_white] hover:bg-brand-50 active:bg-brand-100",
        ghost: "text-brand-700 hover:bg-brand-500/10 active:bg-brand-500/15",
        destructive: "bg-bad text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.2),0_6px_16px_-6px_rgb(220_38_38/0.55)] hover:bg-red-700 active:bg-red-800",
        ai: "ai-gradient text-white shadow-glow hover:brightness-110",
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
