import type { ReactNode } from "react";
import { Card, CardBody } from "./card";

export function EmptyState({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <Card>
      <CardBody className="space-y-3 py-8 text-center">
        <p className="text-base font-semibold text-ink-900">{title}</p>
        <div className="mx-auto max-w-prose text-sm text-ink-600">{children}</div>
        {action && <div className="flex justify-center">{action}</div>}
      </CardBody>
    </Card>
  );
}
