"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { resendConfirmation, signIn, signUp, type AuthState } from "./actions";

const INITIAL: AuthState = {};
const FIELD = "h-11 w-full rounded-lg border border-line bg-white px-3 text-base text-ink-900 placeholder:text-ink-500 focus:border-brand-600";

export function LoginForm() {
  const [mode, setMode] = useState<"sign-in" | "sign-up">("sign-in");
  const [signInState, signInAction, signingIn] = useActionState(signIn, INITIAL);
  const [signUpState, signUpAction, signingUp] = useActionState(signUp, INITIAL);
  const [resendState, resendAction, resending] = useActionState(resendConfirmation, INITIAL);
  const [showResend, setShowResend] = useState(false);
  const errorParam = useSearchParams().get("error");
  const callbackFailed = errorParam === "callback" || errorParam === "expired";

  const isSignUp = mode === "sign-up";
  const state = isSignUp ? signUpState : signInState;

  return (
    <div className="space-y-5">
      <form action={isSignUp ? signUpAction : signInAction} className="space-y-4" noValidate>
        {isSignUp && (
          <div className="space-y-1.5">
            <label htmlFor="full_name" className="text-sm font-medium text-ink-900">
              Your name
            </label>
            <input id="full_name" name="full_name" type="text" autoComplete="name" className={FIELD} />
          </div>
        )}
        <div className="space-y-1.5">
          <label htmlFor="email" className="text-sm font-medium text-ink-900">
            Email
          </label>
          <input id="email" name="email" type="email" autoComplete="email" inputMode="email" required className={FIELD} />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="password" className="text-sm font-medium text-ink-900">
            Password
          </label>
          <input id="password" name="password" type="password" autoComplete={isSignUp ? "new-password" : "current-password"} required minLength={isSignUp ? 8 : undefined} className={FIELD} />
          {isSignUp && <p className="text-xs text-ink-600">At least 8 characters.</p>}
          {!isSignUp && (
            <Link href="/login/forgot" className="inline-flex min-h-11 items-center rounded text-sm font-medium text-brand-600 underline-offset-2 hover:underline">
              Forgot password?
            </Link>
          )}
        </div>

        <div aria-live="polite" className="space-y-2">
          {callbackFailed && !state.error && !state.message && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">That link did not work, has expired or was already used. If you have confirmed your email, sign in. If not, ask for a new link below.</p>}
          {state.error && (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {state.error}
            </p>
          )}
          {state.message && <p className="rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-900">{state.message}</p>}
        </div>

        <Button type="submit" className="w-full" loading={isSignUp ? signingUp : signingIn}>
          {isSignUp ? "Create account" : "Sign in"}
        </Button>
      </form>

      {(showResend || callbackFailed) && (
        <form action={resendAction} className="space-y-3 rounded-lg border border-line p-3" noValidate>
          <div className="space-y-1.5">
            <label htmlFor="resend-email" className="text-sm font-medium text-ink-900">
              Send the confirmation link again
            </label>
            <input id="resend-email" name="email" type="email" autoComplete="email" inputMode="email" required placeholder="you@company.com" className={FIELD} />
          </div>
          <div aria-live="polite">
            {resendState.error && (
              <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                {resendState.error}
              </p>
            )}
            {resendState.message && <p className="rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-900">{resendState.message}</p>}
          </div>
          <Button type="submit" variant="secondary" className="w-full" loading={resending}>
            Resend link
          </Button>
        </form>
      )}

      {!showResend && !callbackFailed && (
        <p className="text-center text-sm text-ink-600">
          Did not get the confirmation email?{" "}
          <button type="button" onClick={() => setShowResend(true)} className="inline-flex min-h-11 items-center rounded font-medium text-brand-600 underline-offset-2 hover:underline">
            Send it again
          </button>
        </p>
      )}

      <p className="text-center text-sm text-ink-600">
        {isSignUp ? "Already have an account?" : "New here?"}{" "}
        <button type="button" onClick={() => setMode(isSignUp ? "sign-in" : "sign-up")} className="inline-flex min-h-11 items-center rounded font-medium text-brand-600 underline-offset-2 hover:underline">
          {isSignUp ? "Sign in" : "Create an account"}
        </button>
      </p>
    </div>
  );
}
