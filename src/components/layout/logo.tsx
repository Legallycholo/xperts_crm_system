import Link from "next/link";
import { BarChart3 } from "lucide-react";

export function Logo() {
  return (
    <Link href="/" className="flex min-h-11 items-center gap-2 rounded-lg" aria-label="Xperts home">
      <span className="flex size-8 items-center justify-center rounded-lg bg-brand-600 text-white">
        <BarChart3 className="size-5" aria-hidden="true" />
      </span>
      <span className="text-lg font-bold tracking-tight text-ink-900">Xperts</span>
    </Link>
  );
}
