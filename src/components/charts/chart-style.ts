/** Shared chart styling so every chart matches the glass system. */
export const CHART_GRID = { stroke: "#e2e8f0", strokeDasharray: "3 6", vertical: false } as const;

export const CHART_AXIS_TICK = { fill: "#475569", fontSize: 12 } as const;

export const CHART_TOOLTIP = {
  contentStyle: {
    borderRadius: 14,
    border: "1px solid rgb(255 255 255 / 0.8)",
    background: "rgb(255 255 255 / 0.85)",
    backdropFilter: "blur(16px) saturate(170%)",
    WebkitBackdropFilter: "blur(16px) saturate(170%)",
    boxShadow: "0 12px 32px -8px rgb(30 64 175 / 0.25)",
    padding: "8px 12px",
  },
  labelStyle: { color: "#0f172a", fontWeight: 600, marginBottom: 2 },
  cursor: { stroke: "#93c5fd", strokeWidth: 1.5, strokeDasharray: "4 4" },
} as const;
