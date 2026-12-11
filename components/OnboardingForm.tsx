/** Create-business form (name, opening cash). Display only. */
import type { FormEvent } from "react";
import { T } from "@/lib/text";
import type { BusinessErrors, BusinessValues } from "@/lib/client/account-forms";
import { Notice } from "./Notice";

export interface OnboardingFormProps {
  values: BusinessValues;
  errors: BusinessErrors;
  saving: boolean;
  error: string | null;
  onChange: (field: keyof BusinessValues, value: string) => void;
  onSubmit: (event: FormEvent) => void;
}

export function OnboardingForm(p: OnboardingFormProps) {
  return (
    <form className="login-form" onSubmit={p.onSubmit} noValidate data-testid="onboarding-form">
      <h1>{T.onboarding.title}</h1>
      <p className="form-subtitle">{T.onboarding.intro}</p>
      <label>
        {T.onboarding.name}
        <input type="text" maxLength={100} value={p.values.name} onChange={(e) => p.onChange("name", e.target.value)} data-testid="onboarding-name" />
        {p.errors.name && (
          <span className="field-error" data-testid="error-name">
            {p.errors.name}
          </span>
        )}
      </label>
      <label>
        {T.onboarding.openingCash}
        <input
          type="text"
          inputMode="numeric"
          value={p.values.openingCash}
          onChange={(e) => p.onChange("openingCash", e.target.value)}
          data-testid="onboarding-opening-cash"
        />
        <small className="hint">{T.onboarding.openingCashHelp}</small>
        {p.errors.openingCash && (
          <span className="field-error" data-testid="error-opening-cash">
            {p.errors.openingCash}
          </span>
        )}
      </label>
      {p.error && <Notice kind="error" message={p.error} testId="onboarding-error" />}
      <button type="submit" disabled={p.saving} data-testid="onboarding-submit">
        {p.saving ? T.onboarding.submitting : T.onboarding.submit}
      </button>
    </form>
  );
}
