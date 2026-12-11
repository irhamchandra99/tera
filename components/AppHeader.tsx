/** Top bar with navigation and logout. Display only. */
import Link from "next/link";
import { T } from "@/lib/text";

export interface AppHeaderProps {
  businessName: string;
  email: string | null;
  current: "dashboard" | "transactions" | "reports" | "profile" | null;
  onLogout: () => void;
}

export function AppHeader({ businessName, email, current, onLogout }: AppHeaderProps) {
  return (
    <header className="app-header" data-testid="app-header">
      <strong className="app-name">{T.appName}</strong>
      <span className="business-name" data-testid="business-name">
        {businessName}
      </span>
      <nav>
        <Link href="/dashboard" aria-current={current === "dashboard" ? "page" : undefined} data-testid="nav-dashboard">
          {T.nav.dashboard}
        </Link>
        <Link href="/transactions" aria-current={current === "transactions" ? "page" : undefined} data-testid="nav-transactions">
          {T.nav.transactions}
        </Link>
        <Link href="/reports" aria-current={current === "reports" ? "page" : undefined} data-testid="nav-reports">
          {T.nav.reports}
        </Link>
        <Link href="/profile" aria-current={current === "profile" ? "page" : undefined} data-testid="nav-profile">
          {T.nav.profile}
        </Link>
      </nav>
      <span className="user-email">
        {T.nav.signedInAs} {email ?? "-"}
      </span>
      <button type="button" onClick={onLogout} data-testid="logout-button">
        {T.nav.logout}
      </button>
    </header>
  );
}
