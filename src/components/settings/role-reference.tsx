import { Check, Minus } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PERMISSIONS, ROLES, can, type Role } from "@/lib/auth/roles";

export function RoleReference({ current }: { current: Role }) {
  return (
    <Card>
      <CardHeader title="What each role can do" description={`You are signed in as ${ROLES.find((r) => r.role === current)?.label}.`} />
      <CardBody className="space-y-4">
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="What each role can do">
          <table className="w-full text-sm">
            <caption className="sr-only">What each role can do</caption>
            <thead>
              <tr className="border-b border-line text-left text-xs text-ink-600">
                <th scope="col" className="py-2 pr-4 font-medium">
                  Permission
                </th>
                {ROLES.map((r) => (
                  <th key={r.role} scope="col" className="px-3 py-2 text-center font-medium">
                    {r.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {PERMISSIONS.map((p) => (
                <tr key={p.permission}>
                  <th scope="row" className="py-2.5 pr-4 text-left font-normal text-ink-900">
                    {p.label}
                  </th>
                  {ROLES.map((r) => (
                    <td key={r.role} className="px-3 py-2.5 text-center">
                      {can(r.role, p.permission) ? <Check className="mx-auto size-4 text-good" aria-label="Allowed" /> : <Minus className="mx-auto size-4 text-ink-500" aria-label="Not allowed" />}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ul className="space-y-1 text-sm text-ink-600">
          {ROLES.map((r) => (
            <li key={r.role}>
              <strong className="font-medium text-ink-900">{r.label}:</strong> {r.description}
            </li>
          ))}
        </ul>
      </CardBody>
    </Card>
  );
}
