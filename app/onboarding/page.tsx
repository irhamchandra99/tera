"use client";
/**
 * Onboarding: a signed-in user without a business creates one (name and opening cash only),
 * then sees an invitation to complete the business profile (/profile) or go to the dashboard.
 */
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { AuthLayout } from "@/components/AuthLayout";
import { Notice } from "@/components/Notice";
import { OnboardingDone } from "@/components/OnboardingDone";
import { OnboardingForm } from "@/components/OnboardingForm";
import { useBusiness } from "@/lib/client/app-context";
import { useOnboarding } from "@/lib/client/use-onboarding";
import { useSession } from "@/lib/client/use-session";
import { T } from "@/lib/text";

export default function OnboardingPage() {
  const router = useRouter();
  const session = useSession();
  const userId = session.status === "signed-in" ? session.userId : null;
  const business = useBusiness(userId);
  const form = useOnboarding(userId, () => {});

  useEffect(() => {
    if (session.status === "signed-out") router.replace("/login");
    if (business.status === "ready" && !form.done) router.replace("/dashboard");
  }, [session.status, business.status, form.done, router]);

  if (form.done) {
    return (
      <AuthLayout>
        <main>
          <OnboardingDone />
        </main>
      </AuthLayout>
    );
  }

  if (session.status !== "signed-in" || business.status === "loading" || business.status === "ready") {
    return (
      <AuthLayout>
        <main data-testid="page-loading">{T.common.loading}</main>
      </AuthLayout>
    );
  }
  if (business.status === "error") {
    return (
      <AuthLayout>
        <main>
          <Notice kind="error" message={business.message} testId="business-error" />
        </main>
      </AuthLayout>
    );
  }
  return (
    <AuthLayout>
      <main>
        <OnboardingForm values={form.values} errors={form.errors} saving={form.saving} error={form.error} onChange={form.change} onSubmit={form.submit} />
      </main>
    </AuthLayout>
  );
}
