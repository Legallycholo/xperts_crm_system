import { Info } from "lucide-react";
import { DATA_THROUGH } from "@/lib/mock-data";

export function SampleBanner() {
  return (
    <div role="note" className="flex items-start gap-2 rounded-lg border border-brand-200 bg-brand-50 px-3 py-2.5 text-sm text-brand-900">
      <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <p>
        <strong className="font-semibold">Sample data.</strong> Numbers are illustrative, through {DATA_THROUGH}. Live Google Ads, Analytics and finance connections come in Phase 2.
      </p>
    </div>
  );
}
