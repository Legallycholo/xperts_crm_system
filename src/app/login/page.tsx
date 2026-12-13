import type { Metadata } from "next";
import { Suspense } from "react";
import { Logo } from "@/components/layout/logo";
import { Card, CardBody } from "@/components/ui/card";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="wash w-full max-w-sm space-y-6">
        <div className="flex justify-center">
          <Logo />
        </div>
        <Card variant="glass">
          <CardBody className="space-y-5">
            <div>
              <h1 className="text-xl font-bold tracking-tight">Welcome</h1>
              <p className="mt-1 text-sm text-ink-600">Sign in to see your marketing and finance board.</p>
            </div>
            <Suspense fallback={<div className="h-64" />}>
              <LoginForm />
            </Suspense>
          </CardBody>
        </Card>
        <p className="text-center text-xs text-ink-600">Invited to a team? Create your account with the email address you were invited at.</p>
      </div>
    </main>
  );
}
