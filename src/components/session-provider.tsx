"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { AppSession } from "@/lib/auth/session";
import type { Role } from "@/lib/auth/roles";

const SessionContext = createContext<AppSession | null>(null);

export function SessionProvider({ session, children }: { session: AppSession; children: ReactNode }) {
  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>;
}

export function useSession(): AppSession {
  const session = useContext(SessionContext);
  if (!session) throw new Error("useSession must be used inside SessionProvider");
  return session;
}

export function useRole(): Role {
  return useSession().role;
}
