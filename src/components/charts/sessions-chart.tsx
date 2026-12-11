"use client";

import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatNumber, formatNumberCompact } from "@/lib/metrics";
import type { SeriesPoint } from "@/lib/data/types";

export function SessionsChart({ data }: { data: SeriesPoint[] }) {
  const total = data.reduce((s, d) => s + d.sessions, 0);
  return (
    <div role="img" aria-label={`Sessions over time. Total ${formatNumber(total)} sessions.`} className="h-56 w-full md:h-64">
      <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 640, height: 256 }}>
        <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid stroke="#e2e8f0" vertical={false} />
          <XAxis dataKey="label" tick={{ fill: "#475569", fontSize: 12 }} tickLine={false} axisLine={{ stroke: "#e2e8f0" }} minTickGap={24} />
          <YAxis tick={{ fill: "#475569", fontSize: 12 }} tickLine={false} axisLine={false} width={44} tickFormatter={(v: number) => formatNumberCompact(v)} />
          <Tooltip formatter={(v) => formatNumber(Number(v))} contentStyle={{ borderRadius: 8, borderColor: "#e2e8f0" }} />
          <Area type="monotone" dataKey="sessions" name="Sessions" stroke="#1d4ed8" strokeWidth={2} fill="#bfdbfe" fillOpacity={0.7} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
