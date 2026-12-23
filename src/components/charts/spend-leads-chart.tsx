"use client";

import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatCurrency, formatCurrencyCompact, formatNumber } from "@/lib/metrics";
import { CHART_AXIS_TICK, CHART_GRID, CHART_TOOLTIP } from "./chart-style";

/** Two small charts, one above the other, share the same days: money and leads never share an axis. */
export function SpendLeadsChart({ data }: { data: { label: string; spend: number; leads: number }[] }) {
  const spend = data.reduce((s, d) => s + d.spend, 0);
  const leads = data.reduce((s, d) => s + d.leads, 0);
  const axis = { tick: CHART_AXIS_TICK, tickLine: false } as const;
  return (
    <div role="img" aria-label={`Facebook spend ${formatCurrency(spend)} and ${formatNumber(leads)} leads over time.`} className="space-y-1">
      <div className="h-40 w-full">
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 640, height: 160 }}>
          <ComposedChart data={data} syncId="fb" margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid {...CHART_GRID} />
            <XAxis dataKey="label" hide />
            <YAxis {...axis} axisLine={false} width={52} tickFormatter={(v: number) => formatCurrencyCompact(v)} />
            <Tooltip formatter={(v) => formatCurrency(Number(v))} {...CHART_TOOLTIP} />
            <Legend verticalAlign="top" align="left" height={26} />
            <Line type="monotone" dataKey="spend" name="Spend" stroke="#0866ff" strokeWidth={2.5} dot={false} animationDuration={900} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div className="h-36 w-full">
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 640, height: 144 }}>
          <ComposedChart data={data} syncId="fb" margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid {...CHART_GRID} />
            <XAxis dataKey="label" {...axis} axisLine={{ stroke: "#e2e8f0" }} minTickGap={28} />
            <YAxis {...axis} axisLine={false} width={52} allowDecimals={false} />
            <Tooltip formatter={(v) => formatNumber(Number(v))} {...CHART_TOOLTIP} cursor={{ fill: "rgb(59 130 246 / 0.08)" }} />
            <Legend verticalAlign="top" align="left" height={26} />
            <Bar dataKey="leads" name="Leads" fill="#047857" radius={[4, 4, 0, 0]} maxBarSize={24} animationDuration={700} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
