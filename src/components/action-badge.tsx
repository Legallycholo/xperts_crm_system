import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { Action } from "@/lib/recommendations";

const CONFIG = {
  increase: { tone: "good", label: "Increase", Icon: ArrowUpRight },
  hold: { tone: "neutral", label: "Hold", Icon: Minus },
  reduce: { tone: "bad", label: "Reduce", Icon: ArrowDownRight },
} as const;

export function ActionBadge({ action }: { action: Action }) {
  const { tone, label, Icon } = CONFIG[action];
  return (
    <Badge tone={tone} icon={<Icon className="size-3.5" aria-hidden="true" />}>
      {label}
    </Badge>
  );
}
