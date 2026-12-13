import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type Column<T> = {
  header: string;
  cell: (row: T) => ReactNode;
  align?: "left" | "right";
  /** Used as the card title on mobile. Exactly one column should set this. */
  primary?: boolean;
};

/** Table on md+, stacked cards on phones. */
export function DataTable<T>({ columns, rows, rowKey, caption }: { columns: Column<T>[]; rows: T[]; rowKey: (row: T) => string; caption: string }) {
  const primary = columns.find((c) => c.primary) ?? columns[0];
  const rest = columns.filter((c) => c !== primary);
  return (
    <>
      <div className="hidden overflow-x-auto md:block" tabIndex={0} role="region" aria-label={caption}>
        <table className="w-full text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr className="border-b border-line text-left text-xs font-semibold tracking-wide text-ink-500 uppercase">
              {columns.map((c) => (
                <th key={c.header} scope="col" className={cn("px-5 py-2.5 font-medium whitespace-nowrap", c.align === "right" && "text-right")}>
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((row) => (
              <tr key={rowKey(row)} className="transition-colors duration-200 hover:bg-brand-50/70">
                {columns.map((c) => (
                  <td key={c.header} className={cn("tabular px-5 py-3", c.align === "right" && "text-right", c === primary && "font-medium text-ink-900")}>
                    {c.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="divide-y divide-line md:hidden" aria-label={caption}>
        {rows.map((row) => (
          <li key={rowKey(row)} className="px-4 py-3">
            <div className="font-medium text-ink-900">{primary.cell(row)}</div>
            <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
              {rest.map((c) => (
                <div key={c.header}>
                  <dt className="text-xs text-ink-600">{c.header}</dt>
                  <dd className="tabular text-ink-900">{c.cell(row)}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
    </>
  );
}
