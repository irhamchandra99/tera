/** Onboarding: create the signed-in user's business. */
import { useState, type FormEvent } from "react";
import { browserClient } from "@/lib/supabase/browser";
import { validateBusiness, type BusinessErrors, type BusinessValues } from "./account-forms";
import { createBusiness } from "./data";
import { currentPeriod } from "./format";

/** onDone runs after the business is saved (the page then shows the profile invitation). */
export function useOnboarding(userId: string | null, onDone: () => void) {
  const [values, setValues] = useState<BusinessValues>({ name: "", openingCash: "" });
  const [errors, setErrors] = useState<BusinessErrors>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  function change(field: keyof BusinessValues, value: string) {
    setValues((v) => ({ ...v, [field]: value }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!userId) return;
    const checked = validateBusiness(values);
    if (!checked.ok) {
      setErrors(checked.errors);
      return;
    }
    setSaving(true);
    setError(null);
    const res = await createBusiness(browserClient(), userId, checked.data, currentPeriod());
    setSaving(false);
    if (!res.ok) setError(res.message);
    else {
      setDone(true);
      onDone();
    }
  }

  return { values, errors, saving, error, done, change, submit };
}
