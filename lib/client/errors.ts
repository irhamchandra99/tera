/**
 * Maps database, auth, and network errors to plain Indonesian messages (lib/text.ts).
 * Database trigger errors start with a stable code (TERA_..., SPEC 4.1).
 */
import { T } from "@/lib/text";

export interface ErrorLike {
  code?: string;
  message?: string;
  status?: number;
  name?: string;
}

function asErrorLike(error: unknown): ErrorLike {
  if (error && typeof error === "object") return error as ErrorLike;
  return { message: String(error ?? "") };
}

function isNetwork(e: ErrorLike): boolean {
  const text = `${e.name ?? ""} ${e.message ?? ""}`;
  return /failed to fetch|networkerror|network request failed|load failed|fetch failed|AuthRetryableFetchError/i.test(text);
}

/** Error from a Supabase table write or read (PostgREST). */
export function mapDbError(error: unknown): string {
  const e = asErrorLike(error);
  const message = e.message ?? "";
  if (message.includes("TERA_PERIOD_SEALED")) return T.errors.periodSealed;
  if (message.includes("TERA_PERIOD_PENDING")) return T.errors.periodPending;
  if (message.includes("TERA_SAMPLE_FORBIDDEN")) return T.errors.sampleForbidden;
  if (message.includes("TERA_SOURCE_LOCKED")) return T.errors.sourceLocked;
  if (message.includes("TERA_BAD_CORRECTION")) return T.errors.badCorrection;
  if (message.includes("TERA_IMMUTABLE")) return T.errors.immutable;
  // Check constraints from migration 0009 (expense category).
  if (/transactions_category(_type)?_check/.test(message)) return T.errors.categoryRequired;
  if (e.code === "42501" || /row-level security|permission denied/i.test(message)) return T.errors.permission;
  if (e.code === "23514" || e.code === "22P02" || e.code === "23502" || e.code === "23503" || e.code === "22007" || e.code === "22008") {
    return T.errors.invalidValue;
  }
  if (isNetwork(e)) return T.errors.network;
  return T.errors.unknown;
}

/**
 * Error from signInWithPassword. Every credential problem gets the same message, so the
 * page never reveals whether an email is registered.
 */
export function mapLoginError(error: unknown): string {
  const e = asErrorLike(error);
  if (e.status === 429 || /rate limit|too many/i.test(e.message ?? "")) return T.login.rateLimited;
  if (isNetwork(e)) return T.login.network;
  return T.login.failed;
}

/**
 * Error from signUp. A weak password is safe to name; every other failure (including "already
 * registered" when confirmation is off) gets one generic message, so the page never reveals
 * whether an email is registered.
 */
export function mapSignUpError(error: unknown): string {
  const e = asErrorLike(error) as ErrorLike & { code?: string };
  const text = `${e.code ?? ""} ${e.message ?? ""}`;
  if (e.status === 429 || /rate limit|too many/i.test(text)) return T.signup.rateLimited;
  if (isNetwork(e)) return T.login.network;
  if (/weak_password|password should|password is too short|at least \d+ characters/i.test(text)) return T.signup.weakPassword;
  return T.signup.failed;
}
