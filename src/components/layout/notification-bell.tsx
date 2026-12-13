import Link from "next/link";
import { Bell } from "lucide-react";
import { getSessionState } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

/** Bell with the number of open alerts plus suggestions waiting for a decision. Hidden if the person turned in-app alerts off. */
export async function NotificationBell() {
  const state = await getSessionState();
  if (state.status !== "ready") return null;
  const { session } = state;
  const supabase = await createClient();
  const isOwner = session.role === "owner";
  const [prefs, alerts, recs, requests] = await Promise.all([
    supabase.from("notification_prefs").select("alerts_in_app").eq("company_id", session.companyId).eq("user_id", session.userId).maybeSingle(),
    supabase.from("alerts").select("id", { count: "exact", head: true }).eq("company_id", session.companyId).is("dismissed_at", null),
    supabase.from("recommendations").select("id", { count: "exact", head: true }).eq("company_id", session.companyId).eq("status", "pending").neq("agent", "weekly_briefing"),
    isOwner ? supabase.from("access_requests").select("id", { count: "exact", head: true }).eq("company_id", session.companyId).eq("status", "pending") : Promise.resolve({ count: 0 }),
  ]);
  const waiting = requests.count ?? 0;
  const enabled = prefs.data?.alerts_in_app ?? true;
  const count = (enabled ? (alerts.count ?? 0) + (recs.count ?? 0) : 0) + waiting;
  // Owners with join requests waiting go straight to Settings, where they decide.
  const href = waiting > 0 && !(enabled && (alerts.count ?? 0) + (recs.count ?? 0) > 0) ? "/settings" : "/agents";
  return (
    <Link href={href} aria-label={count > 0 ? `Notifications: ${count} waiting` : "Notifications: none waiting"} className="press relative inline-flex size-11 items-center justify-center rounded-full text-ink-600 hover:bg-white/70 hover:text-brand-700 md:size-10">
      <Bell className="size-5" aria-hidden="true" />
      {count > 0 && (
        <span aria-hidden="true" className="absolute top-0.5 right-0 inline-flex min-w-5 items-center justify-center rounded-full bg-[linear-gradient(180deg,#ef4444,#dc2626)] px-1 text-xs font-semibold text-white shadow-[0_2px_6px_-1px_rgb(220_38_38/0.6)] ring-2 ring-white">
          {count > 99 ? "99+" : count}
        </span>
      )}
    </Link>
  );
}
