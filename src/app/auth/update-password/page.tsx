import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Logo } from "@/components/layout/logo";
import { Card, CardBody } from "@/components/ui/card";
import { getSessionState } from "@/lib/auth/session";
import { UpdatePasswordForm } from "./update-form";

export const metadata: Metadata = { title: "Choose a new password" };

async function Gate() {
  // The reset link signs the person in through /auth/callback. Without that session there is nothing to update.
  const state = await getSessionState();
  if (state.status === "signed-out") redirect("/login?error=expired");
  return (
    <Card variant="glass">
      <CardBody className="space-y-5">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Choose a new password</h1>
          <p className="mt-1 text-sm text-ink-600">You will stay signed in after saving it.</p>
        </div>
        <UpdatePasswordForm />
      </CardBody>
    </Card>
  );
}

export default function UpdatePasswordPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="wash w-full max-w-sm space-y-6">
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
