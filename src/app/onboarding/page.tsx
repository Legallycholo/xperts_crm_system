import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Logo } from "@/components/layout/logo";
import { Card, CardBody } from "@/components/ui/card";
import { getSessionState } from "@/lib/auth/session";
import { CompanyForm } from "./company-form";

export const metadata: Metadata = { title: "Set up your company" };

async function Gate() {
  const state = await getSessionState();
  if (state.status === "signed-out") redirect("/login");
  if (state.status === "ready") redirect("/");
  return (
    <Card>
      <CardBody className="space-y-5">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Set up your company</h1>
          <p className="mt-1 text-sm text-ink-600">You will be the Owner. You can invite your team afterwards from Settings.</p>
          <p className="mt-2 text-sm text-ink-600">
            Signed in as <span className="font-medium text-ink-900">{state.email}</span>. If a teammate invited you, they need to invite this exact address.
          </p>
        </div>
        <CompanyForm />
      </CardBody>
    </Card>
  );
}

export default function OnboardingPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-brand-50 px-4 py-10">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex justify-center">
          <Logo />
        </div>
        <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-white" />}>
          <Gate />
        </Suspense>
      </div>
    </main>
  );
}
