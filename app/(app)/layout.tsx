"use client";
/**
 * Guard for every signed-in page: no session -> /login. Loads the user's own business once and
 * shares it through AppContextProvider. Data access is still enforced by Row Level Security.
 */
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { AppHeader } from "@/components/AppHeader";
import { Notice } from "@/components/Notice";
import { AppContextProvider, logout, useBusiness } from "@/lib/client/app-context";
import { useSession } from "@/lib/client/use-session";
import { T } from "@/lib/text";

export default function AppLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const session = useSession();
  const business = useBusiness(session.status === "signed-in" ? session.userId : null);

  useEffect(() => {
    if (session.status === "signed-out") router.replace("/login");
    // A signed-in user without a business goes to onboarding to create one.
    if (session.status === "signed-in" && business.status === "none") router.replace("/onboarding");
  }, [session.status, business.status, router]);

  async function onLogout() {
    await logout();
    router.replace("/login");
  }

  if (session.status !== "signed-in" || business.status === "loading") {
    return <main data-testid="page-loading">{T.common.loading}</main>;
  }
  if (business.status === "error") {
    return (
      <main>
        <Notice kind="error" message={business.message} testId="business-error" />
        <button type="button" onClick={business.reload}>
          {T.common.retry}
        </button>
      </main>
    );
  }
  if (business.status === "none") {
    return <main data-testid="page-loading">{T.common.loading}</main>;
  }

  const current = pathname.startsWith("/profile")
    ? "profile"
    : pathname.startsWith("/reports")
    ? "reports"
    : pathname.startsWith("/transactions")
      ? "transactions"
      : pathname.startsWith("/dashboard")
        ? "dashboard"
        : null;
  return (
    <AppContextProvider value={{ userId: session.userId, email: session.email, business: business.business, logout: onLogout, reloadBusiness: business.reload }}>
      <div className="app-shell">
        <AppHeader businessName={business.business.name} email={session.email} current={current} onLogout={onLogout} />
        <main>{children}</main>
      </div>
    </AppContextProvider>
  );
}
