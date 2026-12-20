import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Logo } from "@/components/layout/logo";
import { Card, CardBody } from "@/components/ui/card";
import { getSessionState } from "@/lib/auth/session";
import { myPendingInvitations, myPendingRequest } from "@/lib/invitations";
import { RequestAccessForm, WithdrawButton } from "./access-forms";
import { CompanyForm } from "./company-form";
import { InvitationList } from "./invitation-list";

export const metadata: Metadata = { title: "Set up your company" };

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
      <Card variant="glass">
        <CardBody className="space-y-5">
          <div>
            <h2 className="text-xl font-bold tracking-tight">{invitations.length > 0 ? "Or set up a new company" : "Set up your company"}</h2>
            <p className="mt-1 text-sm text-ink-600">You will be the Owner. You can invite your team afterwards from Settings.</p>
            <p className="mt-2 text-sm text-ink-600">
              Signed in as <span className="font-medium text-ink-900">{state.email}</span>. Invitations only show for this exact, confirmed address.
            </p>
          </div>
          <CompanyForm />
        </CardBody>
      </Card>
      <Card variant="glass">
        <CardBody className="space-y-4">
          <div>
            <h2 className="text-lg font-bold tracking-tight">Join an existing company</h2>
            <p className="mt-1 text-sm text-ink-600">Got a join code from a company Owner? Enter it and they will be asked to approve you.</p>
          </div>
          <RequestAccessForm />
        </CardBody>
      </Card>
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
