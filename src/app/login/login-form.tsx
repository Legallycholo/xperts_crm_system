"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Eye, EyeOff, MailCheck } from "lucide-react";
import { Captcha } from "@/components/auth/captcha";
import { Button } from "@/components/ui/button";
import { googleSignInOn } from "@/lib/auth/public-options";
import { cn } from "@/lib/utils";
import { resendConfirmation, signIn, signInWithGoogle, signUp, type AuthState } from "./actions";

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

      {errorParam === "google" && !state.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">Google sign-in did not work. Try again, or use your email and password.</p>}

      {googleSignInOn && (
        <form action={signInWithGoogle} className="space-y-4">
          <Button type="submit" variant="secondary" className="h-12 w-full text-base">
            <GoogleMark />
            Continue with Google
          </Button>
          <p className="flex items-center gap-3 text-xs text-ink-500 before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">or use your email</p>
        </form>
      )}

      <form key={mode} action={isSignUp ? signUpAction : signInAction} className="space-y-4" noValidate>
        {isSignUp && (
          <Field label="Name" htmlFor="full_name">
            <input id="full_name" name="full_name" type="text" autoComplete="name" defaultValue={state.typed?.name} placeholder="Jane Smith" className={FIELD} />
          </Field>
        )}

        <Field label="Email" htmlFor="email">
          <input id="email" name="email" type="email" autoComplete="email" inputMode="email" required defaultValue={state.typed?.email} placeholder="you@company.com" className={FIELD} />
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

        <Captcha attempt={state} />

        <Button type="submit" className="h-12 w-full text-base" loading={isSignUp ? signingUp : signingIn}>
          {isSignUp ? "Create account" : "Sign in"}
        </Button>
      </form>

      {!isSignUp && signInState.unconfirmed && <ResendLink email={signInState.unconfirmed} />}
    </div>
  );
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" className="size-5" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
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
      {!state.message && <Captcha attempt={state} />}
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
