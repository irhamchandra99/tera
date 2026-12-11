/** Form to record or edit a transaction. Display only: values, errors, and handlers come from props. */
import type { FormEvent } from "react";
import { T } from "@/lib/text";
import type { FieldErrors, TransactionFormValues } from "@/lib/client/transaction-form";

export interface TransactionFormProps {
  mode: "new" | "edit";
  values: TransactionFormValues;
  errors: FieldErrors;
  saving: boolean;
  maxDate: string;
  onChange: (field: keyof TransactionFormValues, value: string) => void;
  onSubmit: (event: FormEvent) => void;
  onCancel: () => void;
}

function FieldError({ message, field }: { message?: string; field: string }) {
  return message ? (
    <span className="field-error" data-testid={`error-${field}`}>
      {message}
    </span>
  ) : null;
}

export function TransactionForm(p: TransactionFormProps) {
  const v = p.values;
  return (
    <form className="transaction-form" onSubmit={p.onSubmit} noValidate data-testid="transaction-form">
      <h2>{p.mode === "edit" ? T.form.titleEdit : T.form.titleNew}</h2>

      <label>
        {T.form.date}
        <input type="date" max={p.maxDate} value={v.trx_date} onChange={(e) => p.onChange("trx_date", e.target.value)} data-testid="input-date" />
        <FieldError message={p.errors.trx_date} field="date" />
      </label>

      <fieldset className="type-field">
        <legend>{T.form.type}</legend>
        {/* Segmented control: tetap radio asli (bisa dipakai keyboard dan pembaca layar). */}
        <div className="segmented">
          {(["in", "out", "prive"] as const).map((t) => (
            <label key={t} className={`segment segment-${t}`}>
              <input type="radio" name="type" value={t} checked={v.type === t} onChange={() => p.onChange("type", t)} data-testid={`input-type-${t}`} />
              <span>{T.types[t]}</span>
            </label>
          ))}
        </div>
        {T.form.typeHints[v.type] && <small className="hint">{T.form.typeHints[v.type]}</small>}
        <FieldError message={p.errors.type} field="type" />
      </fieldset>

      {v.type === "out" && (
        <label>
          {T.form.category}
          <select value={v.category} onChange={(e) => p.onChange("category", e.target.value)} required data-testid="input-category">
            <option value="">{T.form.categoryPlaceholder}</option>
            {(["hpp", "biaya_tetap", "biaya_lain"] as const).map((c) => (
              <option key={c} value={c} data-testid={`input-category-${c}`}>
                {T.categories[c]}
              </option>
            ))}
          </select>
          <small className="hint">{T.form.categoryHelp}</small>
          <FieldError message={p.errors.category} field="category" />
        </label>
      )}

      <label>
        {T.form.channel}
        <select value={v.channel} onChange={(e) => p.onChange("channel", e.target.value)} data-testid="input-channel">
          {(["cash", "qris", "transfer"] as const).map((c) => (
            <option key={c} value={c}>
              {T.channels[c]}
            </option>
          ))}
        </select>
        <FieldError message={p.errors.channel} field="channel" />
      </label>

      <label>
        {T.form.item}
        <input type="text" value={v.item} maxLength={200} onChange={(e) => p.onChange("item", e.target.value)} data-testid="input-item" />
        <FieldError message={p.errors.item} field="item" />
      </label>

      <div className="form-row">
        <label className="field-quantity">
          {T.form.quantity}
          <input type="text" inputMode="numeric" value={v.quantity} onChange={(e) => p.onChange("quantity", e.target.value)} data-testid="input-quantity" />
          <FieldError message={p.errors.quantity} field="quantity" />
        </label>

        <label className="field-amount">
          {T.form.amount}
          <input type="text" inputMode="numeric" value={v.amount} onChange={(e) => p.onChange("amount", e.target.value)} data-testid="input-amount" />
          <FieldError message={p.errors.amount} field="amount" />
        </label>
      </div>

      <label>
        {T.form.note}
        <textarea value={v.note} maxLength={500} onChange={(e) => p.onChange("note", e.target.value)} data-testid="input-note" />
        <FieldError message={p.errors.note} field="note" />
      </label>

      <div className="form-actions">
        {p.mode === "edit" && (
          <button type="button" onClick={p.onCancel} data-testid="transaction-cancel">
            {T.form.cancelEdit}
          </button>
        )}
        <button type="submit" disabled={p.saving} data-testid="transaction-submit">
          {p.saving ? T.form.saving : p.mode === "edit" ? T.form.submitEdit : T.form.submitNew}
        </button>
      </div>
    </form>
  );
}

