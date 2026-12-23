import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Logo } from "@/components/layout/logo";
import { signOut } from "@/app/login/actions";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { getSessionState } from "@/lib/auth/session";
import { myPendingInvitations, myPendingRequest } from "@/lib/invitations";
import { RequestAccessForm, WithdrawButton } from "./access-forms";
import { InvitationList } from "./invitation-list";

export const metadata: Metadata = { title: "Join your team" };

async function Gate() {
  const state = await getSessionState();
  if (state.status === "signed-out") redirect("/login");
  if (state.status === "ready") redirect("/");
  const [invitations, pending] = await Promise.all([myPendingInvitations(), myPendingRequest()]);

  if (pending) {
    return (
      <Card variant="glass">
        <CardBody className="space-y-4">
          <h1 className="text-xl font-bold tracking-tight">Waiting for approval</h1>
          <p className="text-sm text-ink-600">
            You asked to join <span className="font-medium text-ink-900">{pending.company_name}</span> on {new Date(pending.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}. An Owner needs to approve it. Come back to this page, or refresh it, to see the answer.
          </p>
          <p className="text-sm text-ink-600">
            Signed in as <span className="font-medium text-ink-900">{state.email}</span>.
          </p>
          <WithdrawButton />
        </CardBody>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {invitations.length > 0 && (
        <Card variant="glass">
          <CardBody className="space-y-4">
            <div>
              <h1 className="text-xl font-bold tracking-tight">You have {invitations.length === 1 ? "an invitation" : `${invitations.length} invitations`}</h1>
              <p className="mt-1 text-sm text-ink-600">Accept to join the team, or decline if it is not for you.</p>
            </div>
            <InvitationList invitations={invitations} />
          </CardBody>
        </Card>
      )}
      {invitations.length === 0 && (
        <Card variant="glass">
          <CardBody className="space-y-4">
            <div>
              <h1 className="text-xl font-bold tracking-tight">You need an invitation</h1>
              <p className="mt-1 text-sm text-ink-600">
                Ask an Owner to invite <span className="font-medium break-all text-ink-900">{state.email}</span> in Settings. Then refresh this page to accept it.
              </p>
            </div>
            {/* A plain form loads the page fresh from the server. */}
            <form action="/onboarding" method="get">
              <Button type="submit" className="w-full">
                Check again
              </Button>
            </form>
          </CardBody>
        </Card>
      )}
      {invitations.length === 0 && (
        <Card variant="glass">
          <CardBody className="space-y-4">
            <div>
              <h2 className="text-lg font-bold tracking-tight">Have a join code?</h2>
              <p className="mt-1 text-sm text-ink-600">Enter it and an Owner will be asked to approve you.</p>
            </div>
            <RequestAccessForm />
          </CardBody>
        </Card>
      )}
      <form action={signOut} className="text-center">
        <button type="submit" className="inline-flex min-h-11 items-center rounded text-sm font-medium text-brand-600 underline-offset-2 hover:underline">
          Sign out
        </button>
      </form>
    </div>
  );
}

export default function OnboardingPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="wash w-full max-w-md space-y-6">
        <div className="flex justify-center">
          <Logo size="lg" />
        </div>
        <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-white" />}>
          <Gate />
        </Suspense>
      </div>
    </main>
  );
}
