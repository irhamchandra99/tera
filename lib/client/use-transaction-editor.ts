/** Form state for creating, editing, and deleting a transaction. */
import { useState, type FormEvent } from "react";
import { browserClient } from "@/lib/supabase/browser";
import { T } from "@/lib/text";
import { createTransaction, deleteTransaction, updateTransaction, type TransactionItem } from "./data";
import { todayJakarta } from "./format";
import {
  emptyForm,
  formFromRow,
  validateTransaction,
  type FieldErrors,
  type TransactionFormValues,
} from "./transaction-form";

export type Feedback = { kind: "success" | "error"; message: string } | null;

export function useTransactionEditor(businessId: string, onSaved: () => void) {
  const [values, setValues] = useState<TransactionFormValues>(() => emptyForm(todayJakarta()));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);

  function change(field: keyof TransactionFormValues, value: string) {
    setValues((v) => ({ ...v, [field]: value }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  }

  function reset() {
    setValues(emptyForm(todayJakarta()));
    setErrors({});
    setEditingId(null);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const checked = validateTransaction(values);
    if (!checked.ok) {
      setErrors(checked.errors);
      return;
    }
    setSaving(true);
    setFeedback(null);
    const client = browserClient();
    const res = editingId
      ? await updateTransaction(client, editingId, checked.draft)
      : await createTransaction(client, businessId, checked.draft);
    setSaving(false);
    if (!res.ok) {
      setFeedback({ kind: "error", message: res.message });
      return;
    }
    setFeedback({ kind: "success", message: editingId ? T.form.updated : T.form.saved });
    reset();
    onSaved();
  }

  function startEdit(row: TransactionItem) {
    setEditingId(row.id);
    setValues(formFromRow(row));
    setErrors({});
    setFeedback(null);
  }

  async function remove(id: string) {
    if (typeof window !== "undefined" && !window.confirm(T.list.confirmDelete)) return;
    setFeedback(null);
    const res = await deleteTransaction(browserClient(), id);
    if (!res.ok) {
      setFeedback({ kind: "error", message: res.message });
      return;
    }
    if (editingId === id) reset();
    setFeedback({ kind: "success", message: T.form.deleted });
    onSaved();
  }

  return { values, errors, editingId, saving, feedback, change, submit, startEdit, cancelEdit: reset, remove };
}
