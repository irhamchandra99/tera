/**
 * Read-only chain access for verification (SPEC 3.6, 6.1). Never loads PLATFORM_PRIVATE_KEY.
 *
 * ChainGateway (lib/chain/gateway.ts, unchanged) needs an account object even for reads. Here it
 * gets a throwaway account generated in memory for each instance: it holds no funds, is not the
 * contract owner, and is never used to sign, because verification only calls read methods
 * (ensureChain, readContractSeal, readTxDataSeal). The contract address always comes from
 * TERA_CONTRACT_ADDRESS, never from user input (CLAUDE.md rule 13).
 */
import { getAddress, isAddress, type Address } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { ANVIL_CHAIN_ID, ChainConfigError, DEFAULT_GAS_MARGIN_PERCENT, SEPOLIA_CHAIN_ID, type LoadedChain } from "@/lib/chain/config";
import { ChainGateway, type GatewayOptions } from "@/lib/chain/gateway";

type Env = Record<string, string | undefined>;

function address(env: Env, name: string, problems: string[]): Address | null {
  const raw = (env[name] ?? "").trim();
  if (raw === "") {
    problems.push(`${name} belum diisi.`);
    return null;
  }
  if (!isAddress(raw, { strict: false })) {
    problems.push(`${name} bukan alamat Ethereum yang valid.`);
    return null;
  }
  return getAddress(raw);
}

/** Validates the read-side variables only (SEPOLIA_RPC_URL, PLATFORM_ADDRESS, TERA_CONTRACT_ADDRESS). */
export function loadReadOnlyChain(env: Env, options: { allowLocalChain?: boolean } = {}): LoadedChain {
  const problems: string[] = [];
  const rpcUrl = (env.SEPOLIA_RPC_URL ?? "").trim();
  if (rpcUrl === "") problems.push("SEPOLIA_RPC_URL belum diisi.");
  else if (!/^https?:\/\//i.test(rpcUrl)) problems.push("SEPOLIA_RPC_URL harus diawali http:// atau https://.");
  const platformAddress = address(env, "PLATFORM_ADDRESS", problems);
  const contractAddress = address(env, "TERA_CONTRACT_ADDRESS", problems);
  if (problems.length > 0 || !platformAddress || !contractAddress) throw new ChainConfigError(problems);
  return {
    config: {
      mode: "contract",
      rpcUrl,
      chainId: options.allowLocalChain ? ANVIL_CHAIN_ID : SEPOLIA_CHAIN_ID,
      platformAddress,
      contractAddress,
      gasMarginPercent: BigInt(DEFAULT_GAS_MARGIN_PERCENT),
    },
    // Throwaway, unfunded, never used to sign (see file comment).
    account: privateKeyToAccount(generatePrivateKey()),
    secrets: [rpcUrl],
  };
}

export function createReadOnlyGateway(env: Env, options: GatewayOptions & { allowLocalChain?: boolean } = {}): ChainGateway {
  const { allowLocalChain, ...gatewayOptions } = options;
  return new ChainGateway(loadReadOnlyChain(env, { allowLocalChain }), gatewayOptions);
}
