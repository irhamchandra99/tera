/** Session state of the browser Supabase client. */
import { useEffect, useState } from "react";
import { browserClient } from "@/lib/supabase/browser";

export type SessionState =
  | { status: "loading" }
  | { status: "signed-out" }
  | { status: "signed-in"; userId: string; email: string | null };

export function useSession(): SessionState {
  const [state, setState] = useState<SessionState>({ status: "loading" });
  useEffect(() => {
    const client = browserClient();
    let active = true;
    client.auth.getSession().then(({ data }) => {
      if (!active) return;
      const user = data.session?.user;
      setState(user ? { status: "signed-in", userId: user.id, email: user.email ?? null } : { status: "signed-out" });
    });
    const { data } = client.auth.onAuthStateChange((_event, session) => {
      const user = session?.user;
      setState(user ? { status: "signed-in", userId: user.id, email: user.email ?? null } : { status: "signed-out" });
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);
  return state;
}

/** Fresh access token of the current session (refreshed by supabase-js when needed). */
export async function getAccessToken(): Promise<string | null> {
  const { data } = await browserClient().auth.getSession();
  return data.session?.access_token ?? null;
}
