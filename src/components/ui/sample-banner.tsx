import Link from "next/link";
import { Info } from "lucide-react";

export function SampleBanner({ dataThrough, what }: { dataThrough: string; what?: string }) {
  return (
    <div role="note" className="glass-1 flex items-start gap-2.5 rounded-2xl px-3.5 py-3 text-sm text-brand-900">
      <Info className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden="true" />
      <p>
        <strong className="font-semibold">Sample data.</strong> These numbers are illustrative, through {dataThrough}.{" "}
        <Link href="/integrations" className="font-medium underline underline-offset-2">
          {what ? `Connect ${what}` : "Connect Google or import your files"}
        </Link>{" "}
        to replace them with your own.
      </p>
    </div>
  );
}
