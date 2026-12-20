import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/layout/logo";
import { Card, CardBody } from "@/components/ui/card";
import { ForgotForm } from "./forgot-form";

export const metadata: Metadata = { title: "Reset your password" };

export default function ForgotPasswordPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="wash w-full max-w-sm space-y-6">
        <div className="flex justify-center">
          <Logo size="lg" />
        </div>
        <Card variant="glass">
          <CardBody className="space-y-5">
            <div>
              <h1 className="text-xl font-bold tracking-tight">Reset your password</h1>
              <p className="mt-1 text-sm text-ink-600">Enter your email and we will send you a link to choose a new password.</p>
            </div>
            <ForgotForm />
            <p className="text-center text-sm text-ink-600">
              <Link href="/login" className="inline-flex min-h-11 items-center rounded font-medium text-brand-600 underline-offset-2 hover:underline">
                Back to sign in
              </Link>
            </p>
          </CardBody>
        </Card>
      </div>
    </main>
  );
}
