/** Shown after onboarding: invitation to complete the business profile. Display only. */
import Link from "next/link";
import { T } from "@/lib/text";

export function OnboardingDone() {
  return (
    <section className="login-form" data-testid="onboarding-done">
      <h1>{T.onboarding.doneTitle}</h1>
      <p>{T.onboarding.doneText}</p>
      <p>
        <Link href="/profile" className="button" data-testid="onboarding-complete-profile">
          {T.onboarding.completeProfile}
        </Link>
      </p>
      <p>
        <Link href="/dashboard" data-testid="onboarding-skip-profile">
          {T.onboarding.skipProfile}
        </Link>
      </p>
    </section>
  );
}
