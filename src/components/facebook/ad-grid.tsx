"use client";

import { useState } from "react";
import { ExternalLink, Image as ImageIcon, Play } from "lucide-react";
import { BarList } from "@/components/charts/bar-list";
import { Badge } from "@/components/ui/badge";
import { Sheet } from "@/components/ui/sheet";
import { BENCHMARKS, RESULT_LABELS, advice, funnel, grade, type AdView, type Grade, type Verdict } from "@/lib/facebook/summary";
import { formatCurrency, formatCurrencyCents, formatNumber, formatPercent } from "@/lib/metrics";
import { cn } from "@/lib/utils";

const VERDICTS: Record<Verdict, { label: string; tone: "good" | "neutral" | "bad" | "brand" }> = {
  winner: { label: "Winner", tone: "good" },
  steady: { label: "Average", tone: "brand" },
  weak: { label: "Costly", tone: "bad" },
  early: { label: "Too early", tone: "neutral" },
};
const GRADES: Record<Grade, { label: string; tone: "good" | "warn" | "bad" }> = { good: { label: "Strong", tone: "good" }, ok: { label: "Fair", tone: "warn" }, bad: { label: "Weak", tone: "bad" } };

function Thumb({ ad, large }: { ad: AdView; large?: boolean }) {
  const [failed, setFailed] = useState(false);
  const Icon = ad.creative_type === "video" ? Play : ImageIcon;
  return (
    <div className={cn("relative flex items-center justify-center overflow-hidden rounded-xl bg-[linear-gradient(135deg,#bfdbfe,#60a5fa_55%,#1d4ed8)]", large ? "aspect-video w-full" : "aspect-[2/1] w-full sm:aspect-[4/3]")}>
      {ad.thumbnail_url && !failed ? (
        // Facebook's picture addresses change on every sync, so the image optimizer would only add cost.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={ad.thumbnail_url} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} className="size-full object-cover" />
      ) : (
        <Icon className="size-8 text-white/90" aria-hidden="true" />
      )}
    </div>
  );
}

const cost = (v: number | null) => (v === null ? "-" : formatCurrencyCents(v));

export function AdGrid({ ads, account }: { ads: AdView[]; account: string | null }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const ad = ads.find((a) => a.id === openId);
  const shown = all ? ads : ads.slice(0, 9);
  return (
    <>
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {shown.map((a) => (
          <li key={a.id}>
            <button type="button" onClick={() => setOpenId(a.id)} aria-haspopup="dialog" className="press flex h-full w-full flex-col gap-3 rounded-2xl border border-line bg-white p-3 text-left hover:border-brand-300">
              <Thumb ad={a} />
              <span className="flex flex-wrap items-center gap-1.5">
                <Badge tone={VERDICTS[a.verdict].tone}>{VERDICTS[a.verdict].label}</Badge>
                {a.tired && <Badge tone="warn">Getting tired</Badge>}
                {a.status !== "ACTIVE" && a.status !== "UNKNOWN" && <Badge>Not running</Badge>}
              </span>
              <span className="line-clamp-2 font-medium text-ink-900">{a.name}</span>
              <span className="mt-auto grid grid-cols-3 gap-2 text-sm">
                {[["Spend", formatCurrency(a.totals.spend)], [RESULT_LABELS[a.result_type].many, a.result_type === "none" ? "-" : formatNumber(a.totals.results)], ["Cost each", cost(a.costPerResult)]].map(([k, v]) => (
                  <span key={k}>
                    <span className="block text-xs text-ink-600">{k}</span>
                    <span className="tabular font-semibold text-ink-900">{v}</span>
                  </span>
                ))}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {!all && ads.length > shown.length && (
        <button type="button" onClick={() => setAll(true)} className="press mt-4 h-10 rounded-full px-4 text-sm font-medium text-brand-700 hover:bg-brand-50">
          Show all {ads.length}
        </button>
      )}
      <Sheet open={Boolean(ad)} onClose={() => setOpenId(null)} title={ad?.name ?? "Ad"} panel>
        {ad && <AdDetail ad={ad} account={account} />}
      </Sheet>
    </>
  );
}

function AdDetail({ ad, account }: { ad: AdView; account: string | null }) {
  const label = RESULT_LABELS[ad.result_type];
  const steps = funnel(ad.totals, ad.result_type);
  const video = ad.creative_type === "video" && ad.totals.video_3s > 0;
  const hook = GRADES[grade(ad.hookRate, BENCHMARKS.hook)];
  const hold = GRADES[grade(ad.holdRate, BENCHMARKS.hold)];
  return (
    <div className="space-y-5 px-4 pb-8 md:px-5">
      <Thumb ad={ad} large />
      <p className="text-sm text-ink-600">
        {ad.campaign_name}
        {ad.adset_name && `, ${ad.adset_name}`}
      </p>
      <p className="rounded-xl bg-brand-50 px-3 py-2.5 text-sm text-brand-900">{advice(ad)}</p>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
        {[
          ["Spend", formatCurrencyCents(ad.totals.spend)],
          [label.many, ad.result_type === "none" ? "-" : formatNumber(ad.totals.results)],
          [`Cost per ${label.one}`, cost(ad.costPerResult)],
          ["Average for this goal", cost(ad.peerCost)],
          ["Period before", cost(ad.prevCostPerResult)],
          ["Clicked", formatPercent(ad.ctr, 2)],
          ["Seen per person, 7 days", ad.frequency_7d === null ? "-" : `${ad.frequency_7d.toFixed(1)} times`],
          ...(video ? [["Average watch time", `${ad.avgWatch.toFixed(1)} sec`], ["Cost per full view", cost(ad.costPerThruplay)]] : []),
        ].map(([k, v]) => (
          <div key={k}>
            <dt className="text-ink-600">{k}</dt>
            <dd className="tabular font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
      {video && (
        <>
          <ul className="space-y-2 text-sm">
            {[
              { name: "Stops the scroll", value: ad.hookRate, g: hook, note: "watched 3 seconds, out of times shown" },
              { name: "Keeps watching", value: ad.holdRate, g: hold, note: "reached 15 seconds or the end, out of those" },
            ].map((x) => (
              <li key={x.name} className="flex items-center justify-between gap-3">
                <span>
                  <span className="block font-medium text-ink-900">{x.name}</span>
                  <span className="text-xs text-ink-600">{x.note}</span>
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <span className="tabular font-semibold">{formatPercent(x.value, 0)}</span>
                  <Badge tone={x.g.tone}>{x.g.label}</Badge>
                </span>
              </li>
            ))}
          </ul>
          <div>
            <h3 className="mb-3 text-sm font-semibold">From seen to result</h3>
            <BarList label="From seen to result" items={steps.map((s) => ({ label: s.label, value: s.value, display: formatNumber(s.value), sub: formatPercent(ad.totals.impressions ? s.value / ad.totals.impressions : 0, 1) }))} />
          </div>
          <p className="text-xs text-ink-600">Strong, fair and weak use common rules of thumb for video ads, not a Facebook score.</p>
        </>
      )}
      {account && ad.external_id && (
        <a href={`https://adsmanager.facebook.com/adsmanager/manage/ads?act=${encodeURIComponent(account)}&selected_ad_ids=${encodeURIComponent(ad.external_id)}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-brand-700 underline underline-offset-2">
          Open in Ads Manager
          <ExternalLink className="size-4" aria-hidden="true" />
        </a>
      )}
    </div>
  );
}
