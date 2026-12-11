"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { ROLES } from "@/lib/auth/roles";
import { useSession } from "@/components/session-provider";
import { cn } from "@/lib/utils";
import { Logo } from "./logo";
import { SignOutButton } from "./sign-out-button";
import { NAV, isActive } from "./nav-config";
import { useNavHref } from "./use-nav-href";

export function Sidebar() {
  const pathname = usePathname();
  const href = useNavHref();
  const { role, email, companyName } = useSession();
  return (
    <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 flex-col border-r border-line bg-white lg:flex">
      <div className="px-5 py-5">
        <Logo />
      </div>
      <nav aria-label="Main" className="flex-1 space-y-1 px-3">
        {NAV.map(({ href: to, label, icon: Icon }) => {
          const active = isActive(pathname, to);
          return (
            <Link
              key={to}
              href={href(to)}
              aria-current={active ? "page" : undefined}
              className={cn("flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors", active ? "bg-brand-100 text-brand-700" : "text-ink-600 hover:bg-brand-50 hover:text-brand-700")}
            >
              <Icon className="size-5" aria-hidden="true" />
              {label}
            </Link>
          );
        })}
      </nav>
      <div className="space-y-2 border-t border-line px-5 py-4 text-xs text-ink-600">
        <p className="truncate font-medium text-ink-900">{companyName}</p>
        <p className="truncate">{email}</p>
        <p className="flex items-center gap-2">
          Role <Badge tone="brand">{ROLES.find((r) => r.role === role)?.label}</Badge>
        </p>
        <div className="-ml-3 flex items-center gap-2">
          <SignOutButton />
        </div>
        <Link href="/styleguide" className="inline-block rounded text-brand-600 underline-offset-2 hover:underline">
          Style guide
        </Link>
      </div>
    </aside>
  );
}
