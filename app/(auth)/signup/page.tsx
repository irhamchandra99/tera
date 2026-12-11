"use client";
/** Signup page: glue between useSignup and SignupForm. */
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { AuthLayout } from "@/components/AuthLayout";
import { SignupForm } from "@/components/SignupForm";
import { useSession } from "@/lib/client/use-session";
import { useSignup } from "@/lib/client/use-signup";
import { T } from "@/lib/text";

export default function SignupPage() {
  const router = useRouter();
  const session = useSession();
  const s = useSignup(() => router.replace("/onboarding"));

  useEffect(() => {
    if (session.status === "signed-in") router.replace("/dashboard");
  }, [session.status, router]);

  if (session.status !== "signed-out") {
    return (
      <AuthLayout>
        <main data-testid="page-loading">{T.common.loading}</main>
      </AuthLayout>
    );
  }
  return (
    <AuthLayout>
      <main>
        <SignupForm
          email={s.email}
          password={s.password}
          passwordConfirm={s.passwordConfirm}
          submitting={s.submitting}
          error={s.error}
          info={s.info}
          onEmailChange={s.setEmail}
          onPasswordChange={s.setPassword}
          onPasswordConfirmChange={s.setPasswordConfirm}
          onSubmit={s.submit}
        />
      </main>
    </AuthLayout>
  );
}
