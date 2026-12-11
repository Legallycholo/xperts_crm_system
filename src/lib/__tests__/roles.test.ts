import { describe, expect, it } from "vitest";
import { PERMISSIONS, ROLES, can } from "../auth/roles";

describe("roles", () => {
  it("gives owners every permission", () => {
    for (const p of PERMISSIONS) expect(can("owner", p.permission)).toBe(true);
  });

  it("lets marketers edit budgets and approve AI, but not manage team or integrations", () => {
    expect(can("marketer", "budgets:edit")).toBe(true);
    expect(can("marketer", "agents:approve")).toBe(true);
    expect(can("marketer", "contacts:view-pii")).toBe(true);
    expect(can("marketer", "team:manage")).toBe(false);
    expect(can("marketer", "integrations:manage")).toBe(false);
  });

  it("keeps viewers read-only", () => {
    for (const p of PERMISSIONS) expect(can("viewer", p.permission)).toBe(false);
  });

  it("describes every role", () => {
    expect(ROLES.map((r) => r.role)).toEqual(["owner", "marketer", "viewer"]);
  });
});
