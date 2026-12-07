/** Signup form state and submit. */
import { useState, type FormEvent } from "react";
import { browserClient } from "@/lib/supabase/browser";
import { T } from "@/lib/text";
import { validateSignup } from "./account-forms";
import { signUp } from "./data";

export function useSignup(onSignedIn: () => void) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const problem = validateSignup({ email, password, passwordConfirm });
    if (problem) {
      setError(problem);
      return;
    }
    setSubmitting(true);
    setError(null);
    setInfo(null);
    const redirect = typeof window !== "undefined" ? `${window.location.origin}/login` : undefined;
    const res = await signUp(browserClient(), email, password, redirect);
    setSubmitting(false);
    setPassword("");
    setPasswordConfirm("");
    if (!res.ok) {
      setError(res.message);
      return;
    }
    if (res.data.needsConfirmation) setInfo(T.signup.checkEmail);
    else onSignedIn();
  }

  return { email, password, passwordConfirm, setEmail, setPassword, setPasswordConfirm, submitting, error, info, submit };
}
