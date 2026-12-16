/** Validation for the signup and onboarding forms (pure). */
import { normalizeText } from "@/lib/hash/canonicalize";
import { T } from "@/lib/text";
import { parseRupiah } from "./format";

export interface SignupValues {
  email: string;
  password: string;
  passwordConfirm: string;
}

/**
 * Password rules for new accounts (signup only; login must keep accepting older passwords).
 * A symbol is any character that is neither a letter nor a digit. Returns a message naming the
 * rules not met yet, or null when all are met.
 */
export function passwordProblem(password: string): string | null {
  const rules = T.signup.passwordRules;
  const missing: string[] = [];
  if (password.length < 8) missing.push(rules.length);
  if (!/\p{Lu}/u.test(password)) missing.push(rules.uppercase);
  if (!/[0-9]/.test(password)) missing.push(rules.digit);
  if (!/[^\p{L}\p{M}\p{N}]/u.test(password)) missing.push(rules.symbol);
  return missing.length > 0 ? T.signup.passwordMissing(missing) : null;
}

export function validateSignup(v: SignupValues): string | null {
  if (!v.email.trim() || !v.password) return T.signup.emptyFields;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email.trim())) return T.signup.invalidEmail;
  const problem = passwordProblem(v.password);
  if (problem) return problem;
  if (v.password !== v.passwordConfirm) return T.signup.passwordMismatch;
  return null;
}

export interface BusinessValues {
  name: string;
  openingCash: string;
}

export type BusinessErrors = Partial<Record<keyof BusinessValues, string>>;

export function validateBusiness(
  v: BusinessValues,
): { ok: true; data: { name: string; openingCash: number } } | { ok: false; errors: BusinessErrors } {
  const errors: BusinessErrors = {};
  let name = "";
  try {
    name = normalizeText(v.name);
  } catch {
    name = "";
  }
  if (!name) errors.name = T.onboarding.nameRequired;
  else if (name.length > 100) errors.name = T.onboarding.nameTooLong;
  const cash = v.openingCash.trim() === "" ? 0 : parseRupiah(v.openingCash);
  if (cash === null) errors.openingCash = T.onboarding.openingCashInvalid;
  if (Object.keys(errors).length > 0 || cash === null) return { ok: false, errors };
  return { ok: true, data: { name, openingCash: cash } };
}
