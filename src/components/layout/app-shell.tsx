import { Suspense, type ReactNode } from "react";
import { AiProvider } from "@/components/ai/ai-provider";
import { AskAiPanel } from "@/components/ai/ask-ai-panel";
import { BottomTabs } from "./bottom-tabs";
import { QuickAdd } from "./quick-add";
import { DataStatus } from "./data-status";
import { NotificationBell } from "./notification-bell";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <AiProvider>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:text-brand-700">
        Skip to content
      </a>
      <Suspense fallback={null}>
        <Sidebar />
      </Suspense>
      <div className="lg:pl-64">
        <Topbar
          bell={
            <Suspense fallback={<div className="size-11 md:size-9" />}>
              <NotificationBell />
            </Suspense>
          }
          status={
            <Suspense fallback={null}>
              <DataStatus />
            </Suspense>
          }
        />
        <main id="main" className="mx-auto max-w-7xl space-y-6 px-4 py-6 pb-32 lg:px-8 lg:pb-10">
          {children}
        </main>
      </div>
      <Suspense fallback={null}>
        <BottomTabs />
      </Suspense>
      <QuickAdd />
      <Suspense fallback={null}>
        <AskAiPanel />
      </Suspense>
    </AiProvider>
  );
}
