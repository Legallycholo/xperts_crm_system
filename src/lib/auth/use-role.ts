"use client";

import { useSyncExternalStore } from "react";
import type { Role } from "./roles";

// Preview-only store. Real sign-in and per-user roles arrive with Supabase auth.
let current: Role = "owner";
const listeners = new Set<() => void>();

export function setPreviewRole(role: Role) {
  current = role;
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useRole(): Role {
  return useSyncExternalStore(subscribe, () => current, () => "owner" as Role);
}
