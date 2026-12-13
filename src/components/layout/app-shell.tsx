import { Suspense, type ReactNode } from "react";
import { AiProvider } from "@/components/ai/ai-provider";
import { AskAiPanel } from "@/components/ai/ask-ai-panel";
import { ToastProvider } from "@/components/ui/toast";
import { DataStatus } from "./data-status";
import { Drawer } from "./drawer";
import { NotificationBell } from "./notification-bell";
import { PullToRefresh } from "./pull-to-refresh";
import { QuickAdd } from "./quick-add";
import { RouteTransition } from "./route-transition";
import { SectionAccent } from "./section-accent";
import { ShellProvider } from "./shell-provider";
import { Sidebar } from "./sidebar";
import { TabBar } from "./tab-bar";
import { Topbar } from "./topbar";

export function AppShell({ children }: { children: ReactNode }) {
  const status = (
    <Suspense fallback={null}>
      <DataStatus />
    </Suspense>
  );
  return (
    <ToastProvider>
      <ShellProvider>
        <AiProvider>
          <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:text-brand-700">
            Skip to content
          </a>
          <Suspense fallback={null}>
            <SectionAccent />
            <Sidebar />
          </Suspense>
          <div className="transition-[padding] duration-300 ease-(--ease-emphasized) lg:pl-[calc(var(--sidebar-w)+0.75rem)]">
            <Suspense fallback={<div className="h-16" />}>
              <Topbar
                bell={
                  <Suspense fallback={<div className="size-11 md:size-10" />}>
                    <NotificationBell />
                  </Suspense>
                }
                status={status}
              />
            </Suspense>
            <main id="main" className="mx-auto max-w-7xl px-4 pt-3 pb-[calc(var(--tabbar-h)+env(safe-area-inset-bottom)+2.5rem)] lg:px-8 lg:pt-4 lg:pb-12">
              <Suspense fallback={null}>
                <RouteTransition>{children}</RouteTransition>
              </Suspense>
            </main>
          </div>
          <Suspense fallback={null}>
            <TabBar />
            <Drawer status={status} />
            <PullToRefresh />
          </Suspense>
          <QuickAdd />
          <Suspense fallback={null}>
            <AskAiPanel />
          </Suspense>
        </AiProvider>
      </ShellProvider>
    </ToastProvider>
  );
}
