import { Suspense } from "react";
import { AuthGate } from "@/components/layout/auth-gate";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-brand-50" aria-busy="true" />}>
      <AuthGate>{children}</AuthGate>
    </Suspense>
  );
}
