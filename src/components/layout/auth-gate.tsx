import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { SessionProvider } from "@/components/session-provider";
import { getSessionState } from "@/lib/auth/session";
import { AppShell } from "./app-shell";

/** Server-side check: signed in, and a member of a company. Everything below it can trust the role. */
export async function AuthGate({ children }: { children: ReactNode }) {
  const state = await getSessionState();
  if (state.status === "signed-out") redirect("/login");
  if (state.status === "no-company") redirect("/onboarding");
  return (
    <SessionProvider session={state.session}>
      <AppShell>{children}</AppShell>
    </SessionProvider>
  );
}
