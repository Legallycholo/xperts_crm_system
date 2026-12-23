"use client";

import { useState } from "react";
import { Plus, Receipt, UserPlus } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { FormSheet } from "@/components/forms/form-sheet";
import { TextField } from "@/components/forms/fields";
import { CategorySelect } from "@/components/money/money-forms";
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
  const item = "press flex min-h-14 w-full items-center gap-3 rounded-2xl px-4 text-left text-base font-medium text-ink-900 hover:bg-white/70";

  return (
    <>
      <button
        type="button"
        onClick={() => setMenu(true)}
        aria-haspopup="dialog"
        aria-label="Quick add"
        className="press glass-2 fixed right-4 bottom-[calc(var(--tabbar-h)+max(env(safe-area-inset-bottom),0.625rem)+0.875rem)] z-20 inline-flex size-12 items-center justify-center rounded-full text-brand-700 lg:hidden"
      >
        <Plus className="size-6" aria-hidden="true" />
      </button>
      <Sheet open={menu} onClose={() => setMenu(false)} title="Quick add">
        <div className="space-y-1 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <button type="button" className={item} onClick={() => choose("contact")}>
            <span className="flex size-9 items-center justify-center rounded-xl bg-customers/12 text-customers-ink"><UserPlus className="size-5" aria-hidden="true" /></span>
            New contact
          </button>
          <button type="button" className={item} onClick={() => choose("expense")}>
            <span className="flex size-9 items-center justify-center rounded-xl bg-money/12 text-money-ink"><Receipt className="size-5" aria-hidden="true" /></span>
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
        <TextField id="qa-expense-date" name="date" type="date" label="Date" defaultValue={new Intl.DateTimeFormat("en-CA").format(new Date())} required />
        <CategorySelect id="qa-expense-category" />
        <TextField id="qa-expense-amount" name="amount" label="Amount (USD)" inputMode="decimal" required />
      </FormSheet>
    </>
  );
}
