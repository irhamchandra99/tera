"use client";
/** Login page: glue between useLogin and LoginForm. */
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { LoginForm } from "@/components/LoginForm";
import { useLogin } from "@/lib/client/use-login";
import { useSession } from "@/lib/client/use-session";
import { T } from "@/lib/text";

export default function LoginPage() {
  const router = useRouter();
  const session = useSession();
  const login = useLogin(() => router.replace("/transactions"));

  useEffect(() => {
    if (session.status === "signed-in") router.replace("/transactions");
  }, [session.status, router]);

  if (session.status !== "signed-out") return <main data-testid="page-loading">{T.common.loading}</main>;

  return (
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
  );
}
