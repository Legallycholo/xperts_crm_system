"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { FormSheet } from "@/components/forms/form-sheet";
import { SelectField, TextField } from "@/components/forms/fields";
import { addExpense, addRevenue, deleteBudget, deleteExpense, deleteRevenue, saveBudget } from "@/app/(app)/money/actions";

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
          <TextField id={`budget-label-${key}`} name="label" label="Category name" hint="Only needed for a cost category, such as Agency retainer. Match the category you use for expenses so spend counts against it." maxLength={200} />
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

export function AddExpenseButton({ today }: { today: string }) {
  return (
    <FormSheet action={addExpense} title="Add an expense" submitLabel="Save expense" triggerVariant="primary" triggerSize="md" trigger={<><Plus className="size-4" aria-hidden="true" />Add expense</>}>
      <TextField id="expense-date" name="date" type="date" label="Date" defaultValue={today} required />
      <TextField id="expense-category" name="category" label="Category" hint="For example Agency retainer, Creative and content, Tools." required maxLength={120} />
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
    <FormSheet action={addRevenue} title="Add revenue" submitLabel="Save revenue" triggerVariant="secondary" triggerSize="md" trigger={<><Plus className="size-4" aria-hidden="true" />Add revenue</>}>
      <TextField id="revenue-date" name="date" type="date" label="Date" defaultValue={today} required />
      <TextField id="revenue-source" name="source" label="Source (optional)" hint="For example Shopify orders, Invoices, Stripe payouts." maxLength={200} />
      <TextField id="revenue-amount" name="amount" label="Amount (USD)" inputMode="decimal" required />
      <TextField id="revenue-note" name="note" label="Note (optional)" maxLength={500} />
    </FormSheet>
  );
}

export function DeleteRevenueButton({ id, summary }: { id: string; summary: string }) {
  return (
    <FormSheet action={deleteRevenue} title="Delete this revenue entry?" submitLabel="Delete entry" destructive triggerVariant="ghost" triggerLabel={`Delete revenue ${summary}`} trigger={<Trash2 className="size-4" aria-hidden="true" />}>
      <input type="hidden" name="id" value={id} />
      <p className="text-sm text-ink-600">{summary}. This cannot be undone.</p>
    </FormSheet>
  );
}
