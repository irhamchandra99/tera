"use client";
/** Login page: glue between useLogin and LoginForm. */
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { AuthLayout } from "@/components/AuthLayout";
import { LoginForm } from "@/components/LoginForm";
import { useLogin } from "@/lib/client/use-login";
import { useSession } from "@/lib/client/use-session";
import { T } from "@/lib/text";

export default function LoginPage() {
  const router = useRouter();
  const session = useSession();
  const login = useLogin(() => router.replace("/dashboard"));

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
        <LoginForm
          email={login.email}
          password={login.password}
          submitting={login.submitting}
          error={login.error}
          onEmailChange={login.setEmail}
          onPasswordChange={login.setPassword}
          onSubmit={login.submit}
        />
      </main>
    </AuthLayout>
  );
}
