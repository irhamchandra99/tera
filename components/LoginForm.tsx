/** Email + password form. Display only: state and submit come from props. */
import Link from "next/link";
import type { FormEvent } from "react";
import { T } from "@/lib/text";
import { Notice } from "./Notice";

export interface LoginFormProps {
  email: string;
  password: string;
  submitting: boolean;
  error: string | null;
  onEmailChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onSubmit: (event: FormEvent) => void;
}

export function LoginForm(p: LoginFormProps) {
  return (
    <form className="login-form" onSubmit={p.onSubmit} noValidate data-testid="login-form">
      <h1>{T.login.title}</h1>
      <label>
        {T.login.email}
        <input
          type="email"
          autoComplete="email"
          value={p.email}
          onChange={(e) => p.onEmailChange(e.target.value)}
          data-testid="login-email"
        />
      </label>
      <label>
        {T.login.password}
        <input
          type="password"
          autoComplete="current-password"
          value={p.password}
          onChange={(e) => p.onPasswordChange(e.target.value)}
          data-testid="login-password"
        />
      </label>
      {p.error && <Notice kind="error" message={p.error} testId="login-error" />}
      <button type="submit" disabled={p.submitting} data-testid="login-submit">
        {p.submitting ? T.login.submitting : T.login.submit}
      </button>
      <p className="auth-switch">
        {T.login.toSignupPrompt}{" "}
        <Link href="/signup" data-testid="to-signup">
          {T.login.toSignup}
        </Link>
      </p>
    </form>
  );
}
