"use client";

import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatNumber, formatNumberCompact } from "@/lib/metrics";
import type { SeriesPoint } from "@/lib/data/types";
import { CHART_TOOLTIP, CHART_AXIS_TICK, CHART_GRID } from "./chart-style";

export function SessionsChart({ data }: { data: SeriesPoint[] }) {
  const total = data.reduce((s, d) => s + d.sessions, 0);
  return (
    <div role="img" aria-label={`Sessions over time. Total ${formatNumber(total)} sessions.`} className="h-56 w-full md:h-64">
      <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 640, height: 256 }}>
        <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id="fill-sessions" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6366f1" stopOpacity={0.35} />
              <stop offset="100%" stopColor="#6366f1" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid {...CHART_GRID} />
          <XAxis dataKey="label" tick={CHART_AXIS_TICK} tickLine={false} axisLine={{ stroke: "#e2e8f0" }} minTickGap={24} />
          <YAxis tick={CHART_AXIS_TICK} tickLine={false} axisLine={false} width={44} tickFormatter={(v: number) => formatNumberCompact(v)} />
          <Tooltip formatter={(v) => formatNumber(Number(v))} {...CHART_TOOLTIP} />
          <Area type="monotone" dataKey="sessions" name="Sessions" stroke="#4f46e5" strokeWidth={2.5} fill="url(#fill-sessions)" animationDuration={1100} animationEasing="ease-out" activeDot={{ r: 5, strokeWidth: 2, stroke: "#fff" }} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
