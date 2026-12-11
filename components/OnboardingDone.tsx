/** Shown after onboarding: invitation to complete the business profile. Display only. */
import Link from "next/link";
import { T } from "@/lib/text";

export function OnboardingDone() {
  return (
    <section className="login-form" data-testid="onboarding-done">
      <span className="done-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" focusable="false">
          <path d="m5 12.5 4.5 4.5L19 7.5" />
        </svg>
      </span>
      <h1>{T.onboarding.doneTitle}</h1>
      <p className="form-subtitle">{T.onboarding.doneText}</p>
      <p className="done-actions">
        <Link href="/profile" className="button" data-testid="onboarding-complete-profile">
          {T.onboarding.completeProfile}
        </Link>
      </p>
      <p className="auth-switch">
        <Link href="/dashboard" data-testid="onboarding-skip-profile">
          {T.onboarding.skipProfile}
        </Link>
      </p>
    </section>
  );
}
