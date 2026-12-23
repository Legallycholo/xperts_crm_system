"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatNumber } from "@/lib/metrics";
import { CHART_AXIS_TICK, CHART_GRID, CHART_TOOLTIP } from "./chart-style";

export function LeadsChart({ data, name = "Leads" }: { data: { label: string; leads: number }[]; name?: string }) {
  const total = data.reduce((s, d) => s + d.leads, 0);
  return (
    <div role="img" aria-label={`${name} over time. Total ${formatNumber(total)}.`} className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 640, height: 224 }}>
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid {...CHART_GRID} />
          <XAxis dataKey="label" tick={CHART_AXIS_TICK} tickLine={false} axisLine={{ stroke: "#e2e8f0" }} minTickGap={28} />
          <YAxis tick={CHART_AXIS_TICK} tickLine={false} axisLine={false} width={36} allowDecimals={false} />
          <Tooltip formatter={(v) => formatNumber(Number(v))} {...CHART_TOOLTIP} cursor={{ fill: "rgb(59 130 246 / 0.08)" }} />
          <Bar dataKey="leads" name={name} fill="#2563eb" radius={[5, 5, 0, 0]} maxBarSize={28} animationDuration={700} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
