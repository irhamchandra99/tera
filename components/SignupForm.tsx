/** Signup form. Display only. */
import Link from "next/link";
import type { FormEvent } from "react";
import { T } from "@/lib/text";
import { Notice } from "./Notice";

export interface SignupFormProps {
  email: string;
  password: string;
  passwordConfirm: string;
  submitting: boolean;
  error: string | null;
  info: string | null;
  onEmailChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onPasswordConfirmChange: (value: string) => void;
  onSubmit: (event: FormEvent) => void;
}

export function SignupForm(p: SignupFormProps) {
  return (
    <form className="login-form" onSubmit={p.onSubmit} noValidate data-testid="signup-form">
      <h1>{T.signup.title}</h1>
      <p className="form-subtitle">{T.signup.subtitle}</p>
      <label>
        {T.signup.email}
        <input type="email" autoComplete="email" value={p.email} onChange={(e) => p.onEmailChange(e.target.value)} data-testid="signup-email" />
      </label>
      <label>
        {T.signup.password}
        <input type="password" autoComplete="new-password" value={p.password} onChange={(e) => p.onPasswordChange(e.target.value)} data-testid="signup-password" />
      </label>
      <label>
        {T.signup.passwordConfirm}
        <input
          type="password"
          autoComplete="new-password"
          value={p.passwordConfirm}
          onChange={(e) => p.onPasswordConfirmChange(e.target.value)}
          data-testid="signup-password-confirm"
        />
      </label>
      {p.error && <Notice kind="error" message={p.error} testId="signup-error" />}
      {p.info && <Notice kind="info" message={p.info} testId="signup-info" />}
      <button type="submit" disabled={p.submitting} data-testid="signup-submit">
        {p.submitting ? T.signup.submitting : T.signup.submit}
      </button>
      <p className="auth-switch">
        {T.signup.toLoginPrompt}{" "}
        <Link href="/login" data-testid="to-login">
          {T.signup.toLogin}
        </Link>
      </p>
    </form>
  );
}
