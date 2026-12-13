"use client";

import { Area, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatCurrency, formatCurrencyCompact } from "@/lib/metrics";
import type { SeriesPoint } from "@/lib/data/types";
import { CHART_TOOLTIP, CHART_AXIS_TICK, CHART_GRID } from "./chart-style";

export function SpendRevenueChart({ data }: { data: SeriesPoint[] }) {
  const totalSpend = data.reduce((s, d) => s + d.spend, 0);
  const totalRevenue = data.reduce((s, d) => s + d.revenue, 0);
  return (
    <div role="img" aria-label={`Spend versus revenue over time. Total spend ${formatCurrency(totalSpend)}, total revenue ${formatCurrency(totalRevenue)}.`} className="h-60 w-full md:h-72">
      <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 640, height: 288 }}>
        <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id="fill-revenue" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3b82f6" stopOpacity={0.35} />
              <stop offset="100%" stopColor="#3b82f6" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid {...CHART_GRID} />
          <XAxis dataKey="label" tick={CHART_AXIS_TICK} tickLine={false} axisLine={{ stroke: "#e2e8f0" }} minTickGap={24} />
          <YAxis tick={CHART_AXIS_TICK} tickLine={false} axisLine={false} width={48} tickFormatter={(v: number) => formatCurrencyCompact(v)} />
          <Tooltip formatter={(v) => formatCurrency(Number(v))} {...CHART_TOOLTIP} />
          <Legend verticalAlign="top" height={28} iconType="plainline" />
          <Area type="monotone" dataKey="revenue" name="Revenue" stroke="#1d4ed8" strokeWidth={2.5} fill="url(#fill-revenue)" animationDuration={1100} animationEasing="ease-out" activeDot={{ r: 5, strokeWidth: 2, stroke: "#fff" }} />
          <Line type="monotone" dataKey="spend" name="Ad spend" stroke="#4f46e5" strokeWidth={2} strokeDasharray="5 4" dot={false} animationDuration={1300} animationEasing="ease-out" activeDot={{ r: 4, strokeWidth: 2, stroke: "#fff" }} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
