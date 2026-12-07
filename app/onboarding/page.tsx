"use client";
/** Onboarding: a signed-in user without a business creates one. */
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Notice } from "@/components/Notice";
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
  const form = useOnboarding(userId, () => router.replace("/dashboard"));

  useEffect(() => {
    if (session.status === "signed-out") router.replace("/login");
    if (business.status === "ready") router.replace("/dashboard");
  }, [session.status, business.status, router]);

  if (session.status !== "signed-in" || business.status === "loading" || business.status === "ready") {
    return <main data-testid="page-loading">{T.common.loading}</main>;
  }
  if (business.status === "error") {
    return (
      <main>
        <Notice kind="error" message={business.message} testId="business-error" />
      </main>
    );
  }
  return (
    <main>
      <OnboardingForm values={form.values} errors={form.errors} saving={form.saving} error={form.error} onChange={form.change} onSubmit={form.submit} />
    </main>
  );
}
