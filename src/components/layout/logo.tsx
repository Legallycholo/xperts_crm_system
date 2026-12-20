import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";

const HEIGHT = { sm: "h-11", md: "h-20", lg: "h-24" } as const;

/** The Pressure Washing Xperts logo (same artwork as the company website's navbar). */
export function Logo({ compact, size = "md" }: { compact?: boolean; size?: keyof typeof HEIGHT }) {
  return (
    <Link href="/" className="flex min-h-11 shrink-0 items-center rounded-lg" aria-label="Pressure Washing Xperts home">
      <Image
        src="/brand/pwx-logo.png"
        alt="Pressure Washing Xperts"
        width={325}
        height={176}
        priority
        // max-w-none: inside shrink-to-fit containers the default max-width:100% would collapse it to zero width.
        className={cn("max-w-none object-contain", compact ? "h-auto w-14" : cn("w-auto", HEIGHT[size]))}
      />
    </Link>
  );
}
