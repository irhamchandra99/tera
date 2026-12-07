/** Login form state and submit. */
import { useState, type FormEvent } from "react";
import { browserClient } from "@/lib/supabase/browser";
import { T } from "@/lib/text";
import { signIn } from "./data";

export function useLogin(onSuccess: () => void) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!email.trim() || !password) {
      setError(T.login.emptyFields);
      return;
    }
    setSubmitting(true);
    setError(null);
    const result = await signIn(browserClient(), email, password);
    setSubmitting(false);
    if (result.ok) {
      setPassword("");
      onSuccess();
    } else {
      setError(result.message);
    }
  }

  return { email, password, setEmail, setPassword, submitting, error, submit };
}
