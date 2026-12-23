"use server";

import { redirect } from "next/navigation";
import { googleSignInOn } from "@/lib/auth/public-options";
import { siteOrigin } from "@/lib/site-origin";
import { createClient } from "@/lib/supabase/server";

export type AuthState = {
  error?: string;
  message?: string;
  /** Set after sign-up: the address the confirmation link went to. */
  sentTo?: string;
  /** Set when sign-in failed because this address is not confirmed yet. */
  unconfirmed?: string;
  /** What was typed, so a failed try does not empty the form. Never the password. */
  typed?: { email: string; name?: string };
};

const captcha = (formData: FormData) => String(formData.get("captcha") ?? "") || undefined;
const CAPTCHA_FAILED = "Please complete the check that you are a person, then try again.";
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function signIn(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (!EMAIL.test(email) || !password) return { error: "Enter your email and password.", typed: { email } };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password, options: { captchaToken: captcha(formData) } });
  if (error) {
    if (error.code === "captcha_failed") return { error: CAPTCHA_FAILED, typed: { email } };
    if (error.code === "email_not_confirmed") return { error: "Confirm your email first. Check your inbox for the link we sent.", unconfirmed: email, typed: { email } };
    if (error.code === "invalid_credentials") return { error: "Incorrect email or password.", typed: { email } };
    return { error: "We could not reach the sign-in service. Please try again in a moment.", typed: { email } };
  }
  redirect("/");
}

export async function signUp(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const fullName = String(formData.get("full_name") ?? "").trim().slice(0, 120);
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (!EMAIL.test(email)) return { error: "Enter a valid email address.", typed: { email, name: fullName } };
  if (password.length < 8) return { error: "Use a password with at least 8 characters.", typed: { email, name: fullName } };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: `${await siteOrigin()}/auth/callback`, data: { full_name: fullName }, captchaToken: captcha(formData) },
  });
  if (error) {
    if (error.code === "captcha_failed") return { error: CAPTCHA_FAILED, typed: { email, name: fullName } };
    if (error.code === "over_email_send_rate_limit") return { error: "Too many emails sent just now. Wait a few minutes and try again.", typed: { email, name: fullName } };
    if (error.code === "weak_password") return { error: "That password is too easy to guess. Try a longer one.", typed: { email, name: fullName } };
    return { error: "We could not create that account. Check the details and try again.", typed: { email, name: fullName } };
  }
  if (data.session) redirect("/");
  return { sentTo: email };
}

export async function resendConfirmation(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!EMAIL.test(email)) return { error: "Enter a valid email address." };
  const supabase = await createClient();
  const { error } = await supabase.auth.resend({ type: "signup", email, options: { emailRedirectTo: `${await siteOrigin()}/auth/callback`, captchaToken: captcha(formData) } });
  if (error?.code === "captcha_failed") return { error: CAPTCHA_FAILED };
  if (error?.code === "over_email_send_rate_limit") return { error: "Too many emails sent just now. Wait a few minutes and try again." };
  // Same answer whether or not the address exists, so nobody can probe for accounts.
  return { message: "If that address still needs confirming, a new link is on its way." };
}

export async function requestPasswordReset(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!EMAIL.test(email)) return { error: "Enter a valid email address." };
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${await siteOrigin()}/auth/callback?next=/auth/update-password`, captchaToken: captcha(formData) });
  if (error?.code === "captcha_failed") return { error: CAPTCHA_FAILED };
  if (error?.code === "over_email_send_rate_limit") return { error: "Too many emails sent just now. Wait a few minutes and try again." };
  return { message: "If that address has an account, a reset link is on its way." };
}

export async function updatePassword(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  if (password.length < 8) return { error: "Use a password with at least 8 characters." };
  if (password !== confirm) return { error: "The two passwords do not match." };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    if (error.code === "same_password") return { error: "Choose a password you have not used before." };
    if (error.code === "weak_password") return { error: "That password is too easy to guess. Try a longer one." };
    return { error: "We could not change the password. The link may have expired. Request a new one." };
  }
  redirect("/");
}

export async function signInWithGoogle(): Promise<void> {
  if (!googleSignInOn) redirect("/login");
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${await siteOrigin()}/auth/callback` } });
  if (error || !data.url) redirect("/login?error=google");
  redirect(data.url);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
