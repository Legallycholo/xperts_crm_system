"use client";

import { Bar, CartesianGrid, ComposedChart, Legend, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatCurrency, formatCurrencyCompact } from "@/lib/metrics";
import type { MonthPoint } from "@/lib/finance/summary";
import { CHART_AXIS_TICK, CHART_GRID, CHART_TOOLTIP } from "./chart-style";

export function ProfitChart({ data }: { data: MonthPoint[] }) {
  const total = data.reduce((s, d) => s + d.profit, 0);
  return (
    <div role="img" aria-label={`Money in, costs and profit for the last ${data.length} months. Total profit ${formatCurrency(total)}.`} className="h-64 w-full md:h-72">
      <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 640, height: 288 }}>
        <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barGap={2}>
          <CartesianGrid {...CHART_GRID} />
          <XAxis dataKey="label" tick={CHART_AXIS_TICK} tickLine={false} axisLine={{ stroke: "#e2e8f0" }} minTickGap={12} />
          <YAxis tick={CHART_AXIS_TICK} tickLine={false} axisLine={false} width={52} tickFormatter={(v: number) => formatCurrencyCompact(v)} />
          <ReferenceLine y={0} stroke="#94a3b8" />
          <Tooltip formatter={(v) => formatCurrency(Number(v))} {...CHART_TOOLTIP} cursor={{ fill: "rgb(59 130 246 / 0.08)" }} />
          <Legend verticalAlign="top" height={28} />
          <Bar dataKey="income" name="Money in" fill="#2563eb" radius={[5, 5, 0, 0]} maxBarSize={22} animationDuration={700} />
          <Bar dataKey="costs" name="Costs" fill="#94a3b8" radius={[5, 5, 0, 0]} maxBarSize={22} animationDuration={700} />
          <Line type="monotone" dataKey="profit" name="Profit" stroke="#047857" strokeWidth={2.5} dot={{ r: 2.5, fill: "#047857" }} animationDuration={1100} activeDot={{ r: 5, strokeWidth: 2, stroke: "#fff" }} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
