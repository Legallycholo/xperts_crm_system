"use client";

import { useState } from "react";
import { Plus, Receipt, UserPlus } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { FormSheet } from "@/components/forms/form-sheet";
import { TextField } from "@/components/forms/fields";
import { useRole } from "@/components/session-provider";
import { addContact } from "@/app/(app)/customers/actions";
import { addExpense } from "@/app/(app)/money/actions";
import { can } from "@/lib/auth/roles";

/** Phone-only quick add: a round button that offers the two things people enter most while out. */
export function QuickAdd() {
  const role = useRole();
  const [menu, setMenu] = useState(false);
  const [which, setWhich] = useState<"contact" | "expense" | null>(null);
  if (!can(role, "budgets:edit")) return null;
  const choose = (w: "contact" | "expense") => {
    setMenu(false);
    setWhich(w);
  };
  const item = "flex min-h-12 w-full items-center gap-3 rounded-lg px-3 text-left text-base font-medium text-ink-900 hover:bg-brand-50";

  return (
    <>
      <button
        type="button"
        onClick={() => setMenu(true)}
        aria-haspopup="dialog"
        aria-label="Quick add"
        className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] left-4 z-20 inline-flex size-12 items-center justify-center rounded-full bg-white text-brand-700 shadow-lg ring-1 ring-line hover:bg-brand-50 lg:hidden"
      >
        <Plus className="size-6" aria-hidden="true" />
      </button>
      <Sheet open={menu} onClose={() => setMenu(false)} title="Quick add">
        <div className="space-y-1 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <button type="button" className={item} onClick={() => choose("contact")}>
            <UserPlus className="size-5 text-brand-600" aria-hidden="true" />
            New contact
          </button>
          <button type="button" className={item} onClick={() => choose("expense")}>
            <Receipt className="size-5 text-brand-600" aria-hidden="true" />
            New expense
          </button>
        </div>
      </Sheet>
      <FormSheet controlled={{ open: which === "contact", onClose: () => setWhich(null) }} action={addContact} title="Add a contact" submitLabel="Save contact" trigger={null}>
        <TextField id="qa-contact-name" name="name" label="Name" required maxLength={200} />
        <TextField id="qa-contact-email" name="email" type="email" inputMode="email" label="Email (optional)" maxLength={320} />
        <TextField id="qa-contact-phone" name="phone" type="tel" label="Phone (optional)" maxLength={40} />
        <input type="hidden" name="source" value="(direct) / (none)" />
        <input type="hidden" name="stage" value="lead" />
      </FormSheet>
      <FormSheet controlled={{ open: which === "expense", onClose: () => setWhich(null) }} action={addExpense} title="Add an expense" submitLabel="Save expense" trigger={null}>
        <TextField id="qa-expense-date" name="date" type="date" label="Date" defaultValue={new Date().toISOString().slice(0, 10)} required />
        <TextField id="qa-expense-category" name="category" label="Category" required maxLength={120} />
        <TextField id="qa-expense-amount" name="amount" label="Amount (USD)" inputMode="decimal" required />
      </FormSheet>
    </>
  );
}
