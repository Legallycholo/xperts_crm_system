"use client";

import { Check, Minus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PERMISSIONS, ROLES, can, type Role } from "@/lib/auth/roles";
import { setPreviewRole, useRole } from "@/lib/auth/use-role";

export function RolePreview() {
  const role = useRole();
  return (
    <Card>
      <CardHeader title="Roles" description="Preview the app as each role. Real sign-in and per-user roles come with authentication in Phase 1b." />
      <CardBody className="space-y-5">
        <div role="group" aria-label="Preview as role" className="flex flex-wrap gap-2">
          {ROLES.map((r) => (
            <Button key={r.role} variant={role === r.role ? "primary" : "secondary"} size="sm" aria-pressed={role === r.role} onClick={() => setPreviewRole(r.role as Role)}>
              {r.label}
            </Button>
          ))}
        </div>
        <div className="overflow-x-auto">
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
