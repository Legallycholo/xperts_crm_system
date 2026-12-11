import { redirect } from "next/navigation";
import { getSessionState, type AppSession } from "./session";

/** The signed-in session, or a redirect to sign-in / onboarding. */
export async function requireSession(): Promise<AppSession> {
  const state = await getSessionState();
  if (state.status === "signed-out") redirect("/login");
  if (state.status === "no-company") redirect("/onboarding");
  return state.session;
}

export const canWrite = (s: AppSession) => s.role === "owner" || s.role === "marketer";

export const NOT_ALLOWED_WRITE = { error: "Only an Owner or Marketer can do that." };
export const NOT_ALLOWED_OWNER = { error: "Only an Owner can do that." };
