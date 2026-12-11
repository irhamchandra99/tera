/**
 * Kerangka navigasi aplikasi. Display only.
 * Desktop (>= 900px): sidebar kiri (logo, menu, kotak usaha + Keluar).
 * Ponsel (< 900px): bar atas tipis (logo, nama usaha, Keluar) dan <nav> yang SAMA ditata ulang
 * lewat CSS menjadi tab bar bawah, sehingga setiap data-testid hanya muncul sekali di DOM.
 */
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { T } from "@/lib/text";

export interface AppHeaderProps {
  businessName: string;
  email: string | null;
  current: "dashboard" | "transactions" | "reports" | "profile" | null;
  onLogout: () => void;
}

type NavKey = NonNullable<AppHeaderProps["current"]>;

/* Ikon garis buatan sendiri (stroke 1.8, ujung bulat), 20px. */
function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      className="nav-icon"
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

const ICONS: Record<NavKey, ReactNode> = {
  dashboard: (
    <Icon>
      <rect x="3.5" y="3.5" width="7" height="8" rx="1.5" />
      <rect x="13.5" y="3.5" width="7" height="5" rx="1.5" />
      <rect x="13.5" y="11.5" width="7" height="9" rx="1.5" />
      <rect x="3.5" y="14.5" width="7" height="6" rx="1.5" />
    </Icon>
  ),
  transactions: (
    <Icon>
      <path d="M6 3.5h12a1 1 0 0 1 1 1v16l-2.5-1.5L14 20.5l-2-1.5-2 1.5-2.5-1.5L5 20.5v-16a1 1 0 0 1 1-1Z" />
      <path d="M8.5 8h7M8.5 11.5h7M8.5 15h4" />
    </Icon>
  ),
  reports: (
    <Icon>
      <path d="M13.5 3.5H7a1.5 1.5 0 0 0-1.5 1.5v14A1.5 1.5 0 0 0 7 20.5h10a1.5 1.5 0 0 0 1.5-1.5V8.5Z" />
      <path d="M13.5 3.5v5h5" />
      <path d="m9.5 14 1.8 1.8 3.4-3.6" />
    </Icon>
  ),
  profile: (
    <Icon>
      <path d="M4 9.5 5.5 4.5h13L20 9.5" />
      <path d="M4 9.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0" />
      <path d="M5.5 12.5v8h13v-8" />
      <path d="M10 20.5v-4.5h4v4.5" />
    </Icon>
  ),
};

const LOGOUT_ICON = (
  <Icon>
    <path d="M14 4.5h4a1.5 1.5 0 0 1 1.5 1.5v12a1.5 1.5 0 0 1-1.5 1.5h-4" />
    <path d="M10 8l-4 4 4 4M6 12h9" />
  </Icon>
);

const ITEMS: Array<{ key: NavKey; href: string; label: string }> = [
  { key: "dashboard", href: "/dashboard", label: T.nav.dashboard },
  { key: "transactions", href: "/transactions", label: T.nav.transactions },
  { key: "reports", href: "/reports", label: T.nav.reports },
  { key: "profile", href: "/profile", label: T.nav.profile },
];

export function AppHeader({ businessName, email, current, onLogout }: AppHeaderProps) {
  return (
    <header className="app-header" data-testid="app-header">
      <strong className="app-name">
        <Image className="app-logo" src="/tera-logo.png" alt={T.appName} width={900} height={221} priority />
      </strong>

      <nav className="app-nav" aria-label={T.nav.menuLabel}>
        {ITEMS.map((item) => (
          <Link
            key={item.key}
            href={item.href}
            aria-current={current === item.key ? "page" : undefined}
            data-testid={`nav-${item.key}`}
          >
            {ICONS[item.key]}
            <span className="nav-label">{item.label}</span>
          </Link>
        ))}
      </nav>

      <div className="app-account">
        <span className="business-name" data-testid="business-name">
          {businessName}
        </span>
        <span className="user-email">
          {T.nav.signedInAs} {email ?? "-"}
        </span>
        <button type="button" onClick={onLogout} data-testid="logout-button">
          {LOGOUT_ICON}
          <span>{T.nav.logout}</span>
        </button>
      </div>
    </header>
  );
}
