/**
 * Signed-in context for the (app) pages: user and the user's own business, loaded once by
 * the (app) layout. The business id comes from the database, never from user input.
 */
"use client";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { browserClient } from "@/lib/supabase/browser";
import { loadBusiness, signOut, type BusinessInfo } from "./data";

export interface AppContextValue {
  userId: string;
  email: string | null;
  business: BusinessInfo;
  logout: () => Promise<void>;
  /** Reads the business again (for example after the profile page renamed it). */
  reloadBusiness: () => void;
}

const Ctx = createContext<AppContextValue | null>(null);

export function AppContextProvider({ value, children }: { value: AppContextValue; children: ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppContextValue {
  const value = useContext(Ctx);
  if (!value) throw new Error("useApp dipakai di luar (app) layout.");
  return value;
}

export type BusinessState =
  | { status: "loading" }
  | { status: "none" }
  | { status: "error"; message: string }
  | { status: "ready"; business: BusinessInfo };

/** Loads the signed-in user's business. */
export function useBusiness(userId: string | null): BusinessState & { reload: () => void } {
  const [state, setState] = useState<BusinessState>({ status: "loading" });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!userId) return;
    let active = true;
    loadBusiness(browserClient(), userId).then((res) => {
      if (!active) return;
      if (!res.ok) setState({ status: "error", message: res.message });
      else if (!res.data) setState({ status: "none" });
      else setState({ status: "ready", business: res.data });
    });
    return () => {
      active = false;
    };
  }, [userId, tick]);
  return { ...state, reload: () => setTick((t) => t + 1) };
}

export async function logout(): Promise<void> {
  await signOut(browserClient());
}
