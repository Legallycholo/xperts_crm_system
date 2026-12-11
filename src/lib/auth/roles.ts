export type Role = "owner" | "marketer" | "viewer";

export const ROLES: { role: Role; label: string; description: string }[] = [
  { role: "owner", label: "Owner", description: "Full access, including team, integrations and billing." },
  { role: "marketer", label: "Marketer", description: "Edit budgets and approve AI recommendations. Cannot manage team or integrations." },
  { role: "viewer", label: "Viewer", description: "Read-only dashboards. Contact details are masked." },
];

export type Permission =
  | "budgets:edit"
  | "agents:approve"
  | "contacts:view-pii"
  | "integrations:manage"
  | "team:manage";

const GRANTS: Record<Permission, Role[]> = {
  "budgets:edit": ["owner", "marketer"],
  "agents:approve": ["owner", "marketer"],
  "contacts:view-pii": ["owner", "marketer"],
  "integrations:manage": ["owner"],
  "team:manage": ["owner"],
};

export const PERMISSIONS: { permission: Permission; label: string }[] = [
  { permission: "budgets:edit", label: "Edit budgets" },
  { permission: "agents:approve", label: "Approve AI recommendations" },
  { permission: "contacts:view-pii", label: "See contact emails" },
  { permission: "integrations:manage", label: "Connect or disconnect accounts" },
  { permission: "team:manage", label: "Manage team and roles" },
];

export function can(role: Role, permission: Permission): boolean {
  return GRANTS[permission].includes(role);
}
