"use client";

import type { ReactNode } from "react";
import { can, type Permission } from "@/lib/auth/roles";
import { useRole } from "@/lib/auth/use-role";

export function Can({ permission, children, fallback = null }: { permission: Permission; children: ReactNode; fallback?: ReactNode }) {
  const role = useRole();
  return <>{can(role, permission) ? children : fallback}</>;
}
