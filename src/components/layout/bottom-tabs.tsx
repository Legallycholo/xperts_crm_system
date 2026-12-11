"use client";

import Link from "next/link";
import { useState } from "react";
import { usePathname } from "next/navigation";
import { Ellipsis, Sparkles } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { useAi } from "@/components/ai/ai-provider";
import { useSession } from "@/components/session-provider";
import { ROLES } from "@/lib/auth/roles";
import { SignOutButton } from "./sign-out-button";
import { cn } from "@/lib/utils";
import { MOBILE_MORE, MOBILE_TABS, isActive } from "./nav-config";
import { useNavHref } from "./use-nav-href";

export function BottomTabs() {
  const pathname = usePathname();
  const href = useNavHref();
  const { openPanel } = useAi();
  const [moreOpen, setMoreOpen] = useState(false);
  const { email, role, companyName } = useSession();
  const moreActive = MOBILE_MORE.some((i) => isActive(pathname, i.href));
  const tab = "flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium transition-colors";

  return (
    <>
      <button
        type="button"
        onClick={openPanel}
        className="fixed right-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-20 inline-flex h-12 items-center gap-2 rounded-full bg-brand-600 px-5 text-sm font-semibold text-white shadow-lg hover:bg-brand-500 active:bg-brand-700 lg:hidden"
      >
        <Sparkles className="size-4" aria-hidden="true" />
        Ask AI
      </button>
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
        {MOBILE_TABS.map(({ href: to, label, icon: Icon }) => {
          const active = isActive(pathname, to);
          return (
            <Link key={to} href={href(to)} aria-current={active ? "page" : undefined} className={cn(tab, active ? "text-brand-600" : "text-ink-600")}>
              <Icon className="size-5" aria-hidden="true" />
              {label}
            </Link>
          );
        })}
        <button type="button" onClick={() => setMoreOpen(true)} aria-haspopup="dialog" className={cn(tab, moreActive ? "text-brand-600" : "text-ink-600")}>
          <Ellipsis className="size-5" aria-hidden="true" />
          More
        </button>
      </nav>
      <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title="More">
        <ul className="p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          {MOBILE_MORE.map(({ href: to, label, icon: Icon }) => (
            <li key={to}>
              <Link href={href(to)} onClick={() => setMoreOpen(false)} className="flex h-12 items-center gap-3 rounded-lg px-3 text-base font-medium text-ink-900 hover:bg-brand-50">
                <Icon className="size-5 text-brand-600" aria-hidden="true" />
                {label}
              </Link>
            </li>
          ))}
        </ul>
        <div className="border-t border-line px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-sm text-ink-600">
          <p className="truncate font-medium text-ink-900">{companyName}</p>
          <p className="truncate">
            {email} · {ROLES.find((r) => r.role === role)?.label}
          </p>
          <SignOutButton className="-ml-3 mt-1" />
        </div>
      </Sheet>
    </>
  );
}
