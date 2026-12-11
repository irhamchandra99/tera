/** Tes render AppHeader (sidebar desktop + tab bar ponsel dari satu markup). */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AppHeader } from "./AppHeader";

const render = (current: "dashboard" | "transactions" | "reports" | "profile" | null) =>
  renderToStaticMarkup(createElement(AppHeader, { businessName: "Warung Contoh", email: "a@contoh.id", current, onLogout: () => {} }));

describe("AppHeader", () => {
  it("setiap data-testid hanya muncul sekali di DOM", () => {
    const html = render("dashboard");
    for (const id of ["app-header", "business-name", "nav-dashboard", "nav-transactions", "nav-reports", "nav-profile", "logout-button"]) {
      expect(html.match(new RegExp(`data-testid="${id}"`, "g")), id).toHaveLength(1);
    }
    expect(html.match(/<nav\b/g)).toHaveLength(1);
  });

  it("menu aktif ditandai aria-current=page, menu lain tidak", () => {
    const html = render("reports");
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    expect(html).toMatch(/aria-current="page"[^>]*data-testid="nav-reports"/);
    expect(render(null)).not.toContain("aria-current");
  });

  it("menampilkan nama usaha, email, dan logo dengan teks alternatif", () => {
    const html = render("profile");
    expect(html).toContain("Warung Contoh");
    expect(html).toContain("a@contoh.id");
    expect(html).toContain('alt="Tera"');
  });
});
