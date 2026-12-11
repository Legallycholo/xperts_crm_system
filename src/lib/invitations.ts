import { createClient } from "@/lib/supabase/server";
import type { Role } from "@/lib/auth/roles";

export type MyInvitation = { id: string; company_name: string; role: Role; invited_by_name: string | null; expires_at: string };
export type MyPendingRequest = { id: string; company_name: string; created_at: string };

/** Invitations addressed to the signed-in person's confirmed email that they have not answered yet. */
export async function myPendingInvitations(): Promise<MyInvitation[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("my_pending_invitations");
  return data ?? [];
}

/** The access request this person has sent and is still waiting on, if any. */
export async function myPendingRequest(): Promise<MyPendingRequest | null> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("my_pending_request");
  return data?.[0] ?? null;
}
