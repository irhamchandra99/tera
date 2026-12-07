/**
 * Chain configuration for sealing (SPEC 3.5, 3.6, CLAUDE.md rules 6 and 13).
 *
 * Server only. The private key is turned into a viem account here and never stored in the
 * returned config, never logged, and never placed in an error message. Validation errors
 * name the variable, never its value.
 */
import { getAddress, isAddress, type Address, type LocalAccount } from "viem";
import { privateKeyToAccount } from "viem/accounts";

export type SealMode = "contract" | "tx-data";
export const SEAL_MODES: readonly SealMode[] = ["contract", "tx-data"];

export const SEPOLIA_CHAIN_ID = 11155111;
/** Local anvil chain id. Accepted only when the caller passes `allowLocalChain` (tests). */
export const ANVIL_CHAIN_ID = 31337;

export const DEFAULT_GAS_MARGIN_PERCENT = 20;
const MAX_GAS_MARGIN_PERCENT = 500;

export class ChainConfigError extends Error {
  readonly problems: string[];
  constructor(problems: string[]) {
    super(`Konfigurasi blockchain belum benar: ${problems.join(" ")}`);
    this.name = "ChainConfigError";
    this.problems = problems;
  }
}

export interface ChainConfig {
  /** Mode for new seals (SEAL_MODE). Reading always follows reports.seal_mode. */
  mode: SealMode;
  rpcUrl: string;
  chainId: number;
  platformAddress: Address;
  /** TERA_CONTRACT_ADDRESS. Required when mode is `contract`; null only in tx-data mode when unset. */
  contractAddress: Address | null;
  gasMarginPercent: bigint;
}

export interface LoadedChain {
  config: ChainConfig;
  account: LocalAccount;
  /** Values that must never appear in logs or errors (key, RPC URL). */
  secrets: string[];
}

export interface LoadChainOptions {
  /** Accept anvil (31337) instead of Sepolia. Tests only. */
  allowLocalChain?: boolean;
}

type Env = Record<string, string | undefined>;

const PRIVATE_KEY = /^0x[0-9a-fA-F]{64}$/;

function readMode(env: Env, problems: string[]): SealMode {
  const raw = (env.SEAL_MODE ?? "").trim();
  if (raw === "") return "contract";
  if ((SEAL_MODES as readonly string[]).includes(raw)) return raw as SealMode;
  problems.push("SEAL_MODE harus 'contract' atau 'tx-data'.");
  return "contract";
}

function readGasMargin(env: Env, problems: string[]): bigint {
  const raw = (env.SEAL_GAS_MARGIN_PERCENT ?? "").trim();
  if (raw === "") return BigInt(DEFAULT_GAS_MARGIN_PERCENT);
  if (!/^[0-9]{1,3}$/.test(raw) || Number(raw) > MAX_GAS_MARGIN_PERCENT) {
    problems.push(`SEAL_GAS_MARGIN_PERCENT harus bilangan bulat 0 sampai ${MAX_GAS_MARGIN_PERCENT}.`);
    return BigInt(DEFAULT_GAS_MARGIN_PERCENT);
  }
  return BigInt(raw);
}

function readAddress(env: Env, name: string, problems: string[], required: boolean): Address | null {
  const raw = (env[name] ?? "").trim();
  if (raw === "") {
    if (required) problems.push(`${name} belum diisi.`);
    return null;
  }
  if (!isAddress(raw, { strict: false })) {
    problems.push(`${name} bukan alamat Ethereum yang valid.`);
    return null;
  }
  return getAddress(raw);
}

/**
 * Lists configuration problems without building anything. Safe to call at startup:
 * messages contain variable names only.
 */
export function checkChainEnv(env: Env): string[] {
  try {
    loadChainEnv(env);
    return [];
  } catch (error) {
    if (error instanceof ChainConfigError) return error.problems;
    return ["Konfigurasi blockchain tidak bisa dibaca."];
  }
}

/** Validates the environment and builds the signing account. Throws ChainConfigError. */
export function loadChainEnv(env: Env, options: LoadChainOptions = {}): LoadedChain {
  const problems: string[] = [];
  const mode = readMode(env, problems);

  const rpcUrl = (env.SEPOLIA_RPC_URL ?? "").trim();
  if (rpcUrl === "") {
    problems.push("SEPOLIA_RPC_URL belum diisi.");
  } else if (!/^https?:\/\//i.test(rpcUrl)) {
    problems.push("SEPOLIA_RPC_URL harus diawali http:// atau https://.");
  }

  const rawKey = (env.PLATFORM_PRIVATE_KEY ?? "").trim();
  let account: LocalAccount | null = null;
  if (rawKey === "") {
    problems.push("PLATFORM_PRIVATE_KEY belum diisi.");
  } else if (!PRIVATE_KEY.test(rawKey)) {
    problems.push("PLATFORM_PRIVATE_KEY harus berformat 0x diikuti 64 karakter heksadesimal.");
  } else {
    try {
      account = privateKeyToAccount(rawKey.toLowerCase() as `0x${string}`);
    } catch {
      problems.push("PLATFORM_PRIVATE_KEY tidak bisa dipakai sebagai kunci secp256k1.");
    }
  }

  const platformAddress = readAddress(env, "PLATFORM_ADDRESS", problems, true);
  if (account && platformAddress && account.address !== platformAddress) {
    problems.push("PLATFORM_ADDRESS tidak sama dengan alamat dari PLATFORM_PRIVATE_KEY.");
  }

  const contractAddress = readAddress(env, "TERA_CONTRACT_ADDRESS", problems, mode === "contract");
  const gasMarginPercent = readGasMargin(env, problems);

  if (problems.length > 0 || !account || !platformAddress) {
    throw new ChainConfigError(problems.length > 0 ? problems : ["Konfigurasi blockchain tidak lengkap."]);
  }

  const secrets = [rawKey, rawKey.slice(2), rpcUrl].filter((s) => s.length > 0);
  return {
    config: {
      mode,
      rpcUrl,
      chainId: options.allowLocalChain ? ANVIL_CHAIN_ID : SEPOLIA_CHAIN_ID,
      platformAddress,
      contractAddress,
      gasMarginPercent,
    },
    account,
    secrets,
  };
}
