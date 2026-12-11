/** Tes render AuthLayout dan form masuk/daftar/onboarding (server-side render, tanpa DOM). */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { T } from "@/lib/text";
import { AuthLayout } from "./AuthLayout";
import { LoginForm } from "./LoginForm";
import { OnboardingDone } from "./OnboardingDone";
import { SignupForm } from "./SignupForm";

const noop = () => {};

describe("AuthLayout", () => {
  const html = renderToStaticMarkup(createElement(AuthLayout, null, createElement("main", { "data-testid": "isi" }, "form")));

  it("merender isi halaman di kolom kanan", () => {
    expect(html).toContain('<main data-testid="isi">form</main>');
  });

  it("panel kiri: latar hero dekoratif, lapisan gelap, pil, judul, paragraf, dan catatan kecil", () => {
    expect(html).toContain('class="hero-bg" aria-hidden="true"');
    expect(html).toContain('class="auth-hero-shade" aria-hidden="true"');
    for (const text of [T.auth.heroPill, T.auth.heroTitle, T.auth.heroText, T.auth.footnote]) expect(html).toContain(text);
  });

  it("tidak memakai klaim yang dilarang", () => {
    expect(html.toLowerCase()).not.toMatch(/mencegah manipulasi|anti-korupsi|dijamin benar/);
  });
});

describe("form akun tetap memakai data-testid yang sama", () => {
  it("LoginForm", () => {
    const html = renderToStaticMarkup(
      createElement(LoginForm, { email: "", password: "", submitting: false, error: "Galat", onEmailChange: noop, onPasswordChange: noop, onSubmit: noop }),
    );
    for (const id of ["login-form", "login-email", "login-password", "login-submit", "login-error", "to-signup"]) expect(html).toContain(`data-testid="${id}"`);
  });

  it("SignupForm", () => {
    const html = renderToStaticMarkup(
      createElement(SignupForm, {
        email: "",
        password: "",
        passwordConfirm: "",
        submitting: false,
        error: "Galat",
        info: "Info",
        onEmailChange: noop,
        onPasswordChange: noop,
        onPasswordConfirmChange: noop,
        onSubmit: noop,
      }),
    );
    for (const id of ["signup-form", "signup-email", "signup-password", "signup-password-confirm", "signup-submit", "signup-error", "signup-info", "to-login"]) {
      expect(html).toContain(`data-testid="${id}"`);
    }
  });

  it("OnboardingDone", () => {
    const html = renderToStaticMarkup(createElement(OnboardingDone));
    for (const id of ["onboarding-done", "onboarding-complete-profile", "onboarding-skip-profile"]) expect(html).toContain(`data-testid="${id}"`);
  });
});
