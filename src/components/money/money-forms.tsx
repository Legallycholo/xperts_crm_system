"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { FormSheet } from "@/components/forms/form-sheet";
import { SelectField, TextField } from "@/components/forms/fields";
import { COST_CATEGORIES, PAYMENT_METHODS } from "@/lib/finance/categories";
import { addExpense, addRevenue, deleteBudget, deleteExpense, deleteRevenue, saveBudget, keepEntry, linkPayment } from "@/app/(app)/money/actions";

export function BudgetEditor({
  period,
  monthLabel,
  campaignId,
  label,
  amount,
  campaigns,
}: {
  period: string;
  monthLabel: string;
  campaignId?: string | null;
  label?: string;
  amount?: number;
  /** When adding a new line: campaigns that can be picked. */
  campaigns?: { id: string; name: string }[];
}) {
  const adding = campaigns !== undefined;
  const key = `${campaignId ?? label ?? "new"}`;
  return (
    <FormSheet
      action={saveBudget}
      title={adding ? `Add a budget for ${monthLabel}` : `Edit budget: ${label}`}
      submitLabel="Save budget"
      triggerVariant={adding ? "primary" : "ghost"}
      triggerLabel={adding ? "Add budget" : `Edit budget for ${label}`}
      trigger={
        adding ? (
          <>
            <Plus className="size-4" aria-hidden="true" />
            Add budget
          </>
        ) : (
          <>
            <Pencil className="size-4" aria-hidden="true" />
            Edit
          </>
        )
      }
    >
      <input type="hidden" name="period" value={period} />
      {adding ? (
        <>
          <SelectField id={`budget-campaign-${key}`} name="campaign_id" label="Campaign (or leave blank for a cost category)" defaultValue="">
            <option value="">Cost category (not a campaign)</option>
            {campaigns!.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </SelectField>
          <SelectField id={`budget-label-${key}`} name="label" label="Cost category" defaultValue={COST_CATEGORIES[0]}>
            {COST_CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </SelectField>
        </>
      ) : (
        <>
          <input type="hidden" name="campaign_id" value={campaignId ?? ""} />
          <input type="hidden" name="label" value={label ?? ""} />
        </>
      )}
      <TextField id={`budget-amount-${key}`} name="amount" label={`Budget for ${monthLabel} (USD)`} inputMode="decimal" required defaultValue={amount === undefined ? "" : String(amount)} />
    </FormSheet>
  );
}

export function DeleteBudgetButton({ id, label }: { id: string; label: string }) {
  return (
    <FormSheet action={deleteBudget} title={`Remove the budget for ${label}?`} submitLabel="Remove budget" destructive triggerVariant="ghost" triggerLabel={`Remove budget for ${label}`} trigger={<Trash2 className="size-4" aria-hidden="true" />}>
      <input type="hidden" name="id" value={id} />
      <p className="text-sm text-ink-600">The campaign keeps running; only the budget line is removed.</p>
    </FormSheet>
  );
}

export function CategorySelect({ id }: { id: string }) {
  return (
    <SelectField id={id} name="category" label="Category" required defaultValue="">
      <option value="" disabled>
        Choose a category
      </option>
      {COST_CATEGORIES.map((c) => (
        <option key={c}>{c}</option>
      ))}
    </SelectField>
  );
}

export function AddExpenseButton({ today }: { today: string }) {
  return (
    <FormSheet action={addExpense} title="Add an expense" submitLabel="Save expense" triggerVariant="primary" triggerSize="md" trigger={<><Plus className="size-4" aria-hidden="true" />Add expense</>}>
      <TextField id="expense-date" name="date" type="date" label="Date" defaultValue={today} required />
      <CategorySelect id="expense-category" />
      <TextField id="expense-vendor" name="vendor" label="Vendor (optional)" maxLength={200} />
      <TextField id="expense-amount" name="amount" label="Amount (USD)" inputMode="decimal" required />
      <TextField id="expense-note" name="note" label="Note (optional)" maxLength={500} />
    </FormSheet>
  );
}

export function DeleteExpenseButton({ id, summary }: { id: string; summary: string }) {
  return (
    <FormSheet action={deleteExpense} title="Delete this expense?" submitLabel="Delete expense" destructive triggerVariant="ghost" triggerLabel={`Delete expense ${summary}`} trigger={<Trash2 className="size-4" aria-hidden="true" />}>
      <input type="hidden" name="id" value={id} />
      <p className="text-sm text-ink-600">{summary}. This cannot be undone.</p>
    </FormSheet>
  );
}

export function AddRevenueButton({ today }: { today: string }) {
  return (
    <FormSheet action={addRevenue} title="Add money in" submitLabel="Save" triggerVariant="primary" triggerSize="md" trigger={<><Plus className="size-4" aria-hidden="true" />Add money in</>}>
      <TextField id="revenue-date" name="date" type="date" label="Date" defaultValue={today} required />
      <SelectField id="revenue-method" name="method" label="How it was paid" defaultValue="cash">
        {PAYMENT_METHODS.map((m) => (
          <option key={m.value} value={m.value}>
            {m.label}
          </option>
        ))}
      </SelectField>
      <TextField id="revenue-source" name="source" label="Source (optional)" hint="For example the job or the customer type." maxLength={200} />
      <TextField id="revenue-amount" name="amount" label="Amount (USD)" inputMode="decimal" required />
      <TextField id="revenue-note" name="note" label="Note (optional)" maxLength={500} />
      <p className="text-xs text-ink-600">Only for money that did not go through Stripe. Stripe payments are counted from Stripe, so adding them here would count them twice.</p>
    </FormSheet>
  );
}

export function DeleteRevenueButton({ id, summary }: { id: string; summary: string }) {
  return (
    <FormSheet action={deleteRevenue} title="Delete this entry?" submitLabel="Delete entry" destructive triggerVariant="ghost" triggerLabel={`Delete revenue ${summary}`} trigger={<Trash2 className="size-4" aria-hidden="true" />}>
      <input type="hidden" name="id" value={id} />
      <p className="text-sm text-ink-600">{summary}. This cannot be undone.</p>
    </FormSheet>
  );
}

export function LinkPaymentButton({ id, summary, contactId, contacts }: { id: string; summary: string; contactId: string | null; contacts: { id: string; name: string }[] }) {
  return (
    <FormSheet action={linkPayment} title="Whose payment was this?" submitLabel="Save" triggerVariant="ghost" triggerLabel={`Choose the customer for ${summary}`} trigger={contactId ? "Change" : "Link"}>
      <input type="hidden" name="id" value={id} />
      <p className="text-sm text-ink-600">{summary}</p>
      <SelectField id={`link-${id}`} name="contact" label="Customer" defaultValue={contactId ?? ""}>
        <option value="">No customer</option>
        {contacts.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </SelectField>
    </FormSheet>
  );
}

export function KeepEntryButton({ id, summary }: { id: string; summary: string }) {
  return (
    <FormSheet action={keepEntry} title="Keep both?" submitLabel="Keep both" triggerVariant="ghost" triggerLabel={`Keep ${summary}`} trigger="Keep">
      <input type="hidden" name="id" value={id} />
      <p className="text-sm text-ink-600">{summary} stays in your totals as separate money, and this warning goes away.</p>
    </FormSheet>
  );
}
