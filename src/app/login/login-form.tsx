"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Eye, EyeOff, MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { resendConfirmation, signIn, signUp, type AuthState } from "./actions";

const INITIAL: AuthState = {};
const FIELD = "h-12 w-full rounded-xl border border-line bg-white px-3.5 text-base text-ink-900 placeholder:text-ink-500 focus:border-brand-600";
const LINK = "inline-flex min-h-11 items-center rounded font-medium text-brand-600 underline-offset-2 hover:underline";

type Mode = "sign-in" | "sign-up";

export function LoginForm() {
  const params = useSearchParams();
  const [mode, setMode] = useState<Mode>(params.get("mode") === "signup" ? "sign-up" : "sign-in");
  const [signInState, signInAction, signingIn] = useActionState(signIn, INITIAL);
  const [signUpState, signUpAction, signingUp] = useActionState(signUp, INITIAL);
  const [showPassword, setShowPassword] = useState(false);
  const errorParam = params.get("error");
  const linkFailed = errorParam === "callback" || errorParam === "expired";

  const isSignUp = mode === "sign-up";
  const state = isSignUp ? signUpState : signInState;

  // After sign-up: swap the form for a clear "check your email" screen.
  if (isSignUp && signUpState.sentTo) {
    return <CheckEmail email={signUpState.sentTo} onSignIn={() => setMode("sign-in")} />;
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-ink-900/5 p-1" role="group" aria-label="Choose sign in or create account">
        {(["sign-in", "sign-up"] as const).map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={mode === m}
            onClick={() => setMode(m)}
            className={cn(
              "h-10 rounded-lg text-sm font-medium transition-colors",
              mode === m ? "bg-white text-ink-900 shadow-sm" : "text-ink-600 hover:text-ink-900",
            )}
          >
            {m === "sign-in" ? "Sign in" : "Create account"}
          </button>
        ))}
      </div>

      <div>
        <h1 className="text-xl font-bold tracking-tight">{isSignUp ? "Create your account" : "Welcome back"}</h1>
        <p className="mt-1 text-sm text-ink-600">
          {isSignUp ? "It takes less than a minute. Invited by your team? Use the email the invite went to." : "Sign in to your marketing and finance board."}
        </p>
      </div>

      {linkFailed && !state.error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          That link expired or was already used. If you already confirmed your email, just sign in. If not, sign in and we will offer a new link.
        </p>
      )}

      <form key={mode} action={isSignUp ? signUpAction : signInAction} className="space-y-4" noValidate>
        {isSignUp && (
          <Field label="Name" htmlFor="full_name">
            <input id="full_name" name="full_name" type="text" autoComplete="name" placeholder="Jane Smith" className={FIELD} />
          </Field>
        )}

        <Field label="Email" htmlFor="email">
          <input id="email" name="email" type="email" autoComplete="email" inputMode="email" required placeholder="you@company.com" className={FIELD} />
        </Field>

        <Field
          label="Password"
          htmlFor="password"
          aside={
            !isSignUp && (
              <Link href="/login/forgot" className={cn(LINK, "min-h-0 text-sm")}>
                Forgot?
              </Link>
            )
          }
        >
          <div className="relative">
            <input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete={isSignUp ? "new-password" : "current-password"}
              required
              minLength={isSignUp ? 8 : undefined}
              placeholder={isSignUp ? "At least 8 characters" : undefined}
              className={cn(FIELD, "pr-12")}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-xl text-ink-500 hover:text-ink-900"
            >
              {showPassword ? <EyeOff className="size-5" aria-hidden="true" /> : <Eye className="size-5" aria-hidden="true" />}
            </button>
          </div>
        </Field>

        <div aria-live="polite">
          {state.error && (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {state.error}
            </p>
          )}
        </div>

        <Button type="submit" className="h-12 w-full text-base" loading={isSignUp ? signingUp : signingIn}>
          {isSignUp ? "Create account" : "Sign in"}
        </Button>
      </form>

      {!isSignUp && signInState.unconfirmed && <ResendLink email={signInState.unconfirmed} />}
    </div>
  );
}

function Field({ label, htmlFor, aside, children }: { label: string; htmlFor: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <label htmlFor={htmlFor} className="text-sm font-medium text-ink-900">
          {label}
        </label>
        {aside}
      </div>
      {children}
    </div>
  );
}

function CheckEmail({ email, onSignIn }: { email: string; onSignIn: () => void }) {
  return (
    <div className="space-y-5 text-center">
      <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-brand-50 text-brand-600">
        <MailCheck className="size-7" aria-hidden="true" />
      </div>
      <div>
        <h1 className="text-xl font-bold tracking-tight">Check your email</h1>
        <p className="mt-2 text-sm text-ink-600">
          We sent a confirmation link to <span className="font-medium break-all text-ink-900">{email}</span>. Open it to finish creating your account.
        </p>
        <p className="mt-2 text-xs text-ink-500">Not there after a minute? Look in spam or promotions. Already have an account with this email? Sign in instead.</p>
      </div>
      <ResendLink email={email} />
      <button type="button" onClick={onSignIn} className={LINK}>
        Back to sign in
      </button>
    </div>
  );
}

function ResendLink({ email }: { email: string }) {
  const [state, action, pending] = useActionState(resendConfirmation, INITIAL);
  return (
    <form action={action} className="space-y-2" noValidate>
      <input type="hidden" name="email" value={email} />
      <Button type="submit" variant="secondary" className="w-full" loading={pending} disabled={Boolean(state.message)}>
        {state.message ? "Link sent" : "Send the link again"}
      </Button>
      <div aria-live="polite">
        {state.error && (
          <p role="alert" className="text-sm text-red-700">
            {state.error}
          </p>
        )}
        {state.message && <p className="text-sm text-ink-600">{state.message}</p>}
      </div>
    </form>
  );
}
