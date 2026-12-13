import type { ReactNode } from "react";

/** Large page title. On phones it hands over to the compact title in the top bar as you scroll (see Topbar). */
export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
      <div data-page-title>
        <h1 className="flex items-center gap-2.5 text-[1.85rem] leading-tight font-bold tracking-tight text-ink-900 md:text-[2rem]">
          <span aria-hidden="true" className="h-7 w-1.5 rounded-full bg-[linear-gradient(180deg,var(--accent),color-mix(in_oklab,var(--accent)_40%,white))] transition-colors duration-500" />
          {title}
        </h1>
        {description && <p className="mt-1.5 max-w-2xl text-sm text-ink-600">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
