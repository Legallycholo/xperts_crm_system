"use server";

import { redirect } from "next/navigation";
import type { AuthState } from "@/app/login/actions";
import { getSessionState } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export async function createCompany(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const name = String(formData.get("name") ?? "").trim();
  if (name.length < 1 || name.length > 120) return { error: "Enter your company name (up to 120 characters)." };

  const state = await getSessionState();
  if (state.status === "signed-out") redirect("/login");
  if (state.status === "ready") redirect("/");

  const supabase = await createClient();
  // No .select(): the creator becomes owner through a database trigger after the insert.
  const { error } = await supabase.from("companies").insert({ id: crypto.randomUUID(), name, created_by: state.userId });
  if (error) return { error: "We could not create the company. Please try again." };
  redirect("/");
}
