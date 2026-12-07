/**
 * Seal settings from the environment (SPEC 3.5, 5, 5.2, BR-09). Messages name variables only.
 */
import type { SealMode } from "@/lib/chain/config";

export interface SealSettings {
  /** SEAL_MODE for new seals. */
  mode: SealMode;
  /** ALLOW_SEAL_CURRENT_PERIOD (demo only, BR-09, BR-11). */
  allowCurrentPeriod: boolean;
  /** SEAL_PENDING_TIMEOUT_MINUTES (SPEC 5.2 step 5). */
  pendingTimeoutMinutes: number;
  /** SEAL_RECEIPT_TIMEOUT_SECONDS: how long one request waits for the receipt (SPEC 5 step 8). */
  receiptTimeoutMs: number;
  /** APP_BASE_URL without trailing slash; used for the verification URL in the PDF. */
  appBaseUrl: string;
}

export class SealSettingsError extends Error {
  readonly problems: string[];
  constructor(problems: string[]) {
    super(`Konfigurasi segel belum benar: ${problems.join(" ")}`);
    this.name = "SealSettingsError";
    this.problems = problems;
  }
}

type Env = Record<string, string | undefined>;

function intVar(env: Env, name: string, fallback: number, min: number, max: number, problems: string[]): number {
  const raw = (env[name] ?? "").trim();
  if (raw === "") return fallback;
  if (!/^[0-9]+$/.test(raw) || Number(raw) < min || Number(raw) > max) {
    problems.push(`${name} harus bilangan bulat ${min} sampai ${max}.`);
    return fallback;
  }
  return Number(raw);
}

export function loadSealSettings(env: Env): SealSettings {
  const problems: string[] = [];

  const rawMode = (env.SEAL_MODE ?? "").trim();
  let mode: SealMode = "contract";
  if (rawMode === "tx-data") mode = "tx-data";
  else if (rawMode !== "" && rawMode !== "contract") problems.push("SEAL_MODE harus 'contract' atau 'tx-data'.");

  const rawAllow = (env.ALLOW_SEAL_CURRENT_PERIOD ?? "").trim().toLowerCase();
  if (rawAllow !== "" && rawAllow !== "true" && rawAllow !== "false") {
    problems.push("ALLOW_SEAL_CURRENT_PERIOD harus 'true' atau 'false'.");
  }

  const pendingTimeoutMinutes = intVar(env, "SEAL_PENDING_TIMEOUT_MINUTES", 30, 1, 1440, problems);
  const receiptSeconds = intVar(env, "SEAL_RECEIPT_TIMEOUT_SECONDS", 60, 1, 240, problems);

  const base = (env.APP_BASE_URL ?? "").trim().replace(/\/+$/, "");
  if (base === "") problems.push("APP_BASE_URL belum diisi.");
  else if (!/^https?:\/\/[^\s/]+/i.test(base)) problems.push("APP_BASE_URL harus berupa URL http(s).");

  if (problems.length > 0) throw new SealSettingsError(problems);
  return {
    mode,
    allowCurrentPeriod: rawAllow === "true",
    pendingTimeoutMinutes,
    receiptTimeoutMs: receiptSeconds * 1000,
    appBaseUrl: base,
  };
}
