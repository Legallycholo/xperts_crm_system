import Link from "next/link";
import { Info } from "lucide-react";

export function SampleBanner({ dataThrough }: { dataThrough: string }) {
  return (
    <div role="note" className="flex items-start gap-2 rounded-lg border border-brand-200 bg-brand-50 px-3 py-2.5 text-sm text-brand-900">
      <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <p>
        <strong className="font-semibold">Sample data.</strong> These numbers are illustrative, through {dataThrough}.{" "}
        <Link href="/integrations" className="font-medium underline underline-offset-2">
          Connect Google or import your files
        </Link>{" "}
        to replace them with your own.
      </p>
    </div>
  );
}
