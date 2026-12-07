/**
 * viem gateway for sealing and reading seals (SPEC 3.5, 3.6). Server only.
 *
 * - Refuses to work unless the node's chain id is the configured one (Sepolia, or anvil in tests).
 * - Gas = node estimate * (100 + SEAL_GAS_MARGIN_PERCENT) / 100, never a fixed number.
 *   If the estimate reverts, nothing is sent.
 * - Nonce from getTransactionCount(pending) right before sending, one retry on a nonce
 *   conflict. Sends are serialized by the injected `sendLock` (advisory lock in production).
 * - Only hashes go on chain (CLAUDE.md rule 2).
 * - Errors are ChainError with redacted text; the key and RPC URL never leave this module.
 */
import {
  BaseError,
  ContractFunctionRevertedError,
  ExecutionRevertedError,
  NonceTooLowError,
  TransactionNotFoundError,
  TransactionReceiptNotFoundError,
  createPublicClient,
  createWalletClient,
  encodeFunctionData,
  getAbiItem,
  http,
  keccak256,
  stringToBytes,
  type Address,
  type Chain,
  type Hex,
  type LocalAccount,
  type PublicClient,
  type Transport,
  type WalletClient,
} from "viem";
import { foundry, sepolia } from "viem/chains";
import { isHash, toBytes32 } from "@/lib/hash";
import { isValidDocId } from "@/lib/seal/doc-id";
import { abi } from "./abi";
import { ANVIL_CHAIN_ID, SEPOLIA_CHAIN_ID, type ChainConfig, type LoadedChain, type SealMode } from "./config";
import { ChainError, describeError } from "./errors";

/** Runs fn while holding the platform-wide send lock. */
export type SendLock = <T>(fn: () => Promise<T>) => Promise<T>;

export const noLock: SendLock = (fn) => fn();

/** In-process mutex. Enough for one server instance and for tests. */
export function createMemoryLock(): SendLock {
  let tail: Promise<unknown> = Promise.resolve();
  return <T>(fn: () => Promise<T>) => {
    const run = tail.then(fn, fn);
    tail = run.catch(() => undefined);
    return run;
  };
}

export interface GatewayOptions {
  sendLock?: SendLock;
  /** Custom transport (unit tests). Default: http(rpcUrl). */
  transport?: Transport;
  pollingIntervalMs?: number;
}

export interface SentSeal {
  txHash: Hex;
  nonce: number;
  gas: bigint;
}

export interface OnChainSeal {
  dataHash: string;
  fileHash: string;
  /** 0n when the docId is not recorded. */
  sealedAt: bigint;
}

export type TxDataRead =
  | { status: "not-found" }
  | { status: "wrong-sender" }
  | { status: "bad-input" }
  | { status: "ok"; dataHash: string; fileHash: string; blockNumber: bigint | null; sealedAt: bigint | null };

export type ReceiptStatus = { status: "success" | "reverted"; blockNumber: bigint } | null;

export interface SealRequest {
  mode: SealMode;
  docId: string;
  dataHash: string;
  fileHash: string;
}

const ZERO_HASH = "0".repeat(64);

function chainFor(id: number): Chain {
  if (id === SEPOLIA_CHAIN_ID) return sepolia;
  if (id === ANVIL_CHAIN_ID) return foundry;
  throw new ChainError("wrong-chain", `Chain id ${id} tidak didukung.`);
}

function stripHash(value: Hex): string {
  return value.slice(2).toLowerCase();
}

function isNonceConflict(error: unknown): boolean {
  if (error instanceof BaseError) {
    if (error.walk((e) => e instanceof NonceTooLowError)) return true;
  }
  const text = error instanceof BaseError ? `${error.shortMessage} ${error.details ?? ""} ${error.message}` : String(error);
  return /nonce too low|replacement transaction underpriced/i.test(text);
}

function revertName(error: unknown): string | null | undefined {
  if (!(error instanceof BaseError)) return undefined;
  const reverted = error.walk((e) => e instanceof ContractFunctionRevertedError);
  if (reverted instanceof ContractFunctionRevertedError) {
    return reverted.data?.errorName ?? reverted.reason ?? null;
  }
  if (error.walk((e) => e instanceof ExecutionRevertedError)) return null;
  return undefined;
}

export class ChainGateway {
  readonly config: ChainConfig;
  private readonly account: LocalAccount;
  private readonly secrets: string[];
  private readonly publicClient: PublicClient;
  private readonly walletClient: WalletClient;
  private readonly chain: Chain;
  private readonly sendLock: SendLock;
  private chainCheck: Promise<void> | null = null;

  constructor(loaded: LoadedChain, options: GatewayOptions = {}) {
    this.config = loaded.config;
    this.account = loaded.account;
    this.secrets = loaded.secrets;
    this.chain = chainFor(loaded.config.chainId);
    this.sendLock = options.sendLock ?? createMemoryLock();
    const transport = options.transport ?? http(loaded.config.rpcUrl, { retryCount: 1, timeout: 20_000 });
    const pollingInterval = options.pollingIntervalMs ?? 4_000;
    this.publicClient = createPublicClient({ chain: this.chain, transport, pollingInterval }) as PublicClient;
    this.walletClient = createWalletClient({ chain: this.chain, transport, account: this.account, pollingInterval });
  }

  get platformAddress(): Address {
    return this.config.platformAddress;
  }

  /** Redacted short description of an error, safe for server logs. */
  describe(error: unknown): string {
    return describeError(error, this.secrets);
  }

  /** Checks once that the node serves the configured chain. Refuses to continue otherwise. */
  ensureChain(): Promise<void> {
    if (!this.chainCheck) {
      this.chainCheck = (async () => {
        let id: number;
        try {
          id = await this.publicClient.getChainId();
        } catch (error) {
          throw new ChainError("read-failed", "Node blockchain tidak bisa dihubungi.", this.describe(error));
        }
        if (id !== this.config.chainId) {
          throw new ChainError(
            "wrong-chain",
            `Node blockchain melayani chain id ${id}, padahal yang diizinkan hanya ${this.config.chainId}.`,
          );
        }
      })();
      this.chainCheck.catch(() => {
        this.chainCheck = null;
      });
    }
    return this.chainCheck;
  }

  private contract(): Address {
    if (!this.config.contractAddress) {
      throw new ChainError("invalid-input", "TERA_CONTRACT_ADDRESS belum diisi.");
    }
    return this.config.contractAddress;
  }

  private validate(request: SealRequest): void {
    if (!isValidDocId(request.docId)) throw new ChainError("invalid-input", "docId tidak valid.");
    for (const h of [request.dataHash, request.fileHash]) {
      if (!isHash(h) || h === ZERO_HASH) throw new ChainError("invalid-input", "Hash segel tidak valid.");
    }
  }

  private async estimate(request: SealRequest): Promise<{ to: Address; data: Hex; gas: bigint }> {
    const margin = this.config.gasMarginPercent;
    let to: Address;
    let data: Hex;
    let estimate: bigint;
    try {
      if (request.mode === "contract") {
        to = this.contract();
        const args = [request.docId, toBytes32(request.dataHash), toBytes32(request.fileHash)] as const;
        data = encodeFunctionData({ abi, functionName: "seal", args });
        estimate = await this.publicClient.estimateContractGas({
          address: to,
          abi,
          functionName: "seal",
          args,
          account: this.account,
        });
      } else {
        to = this.platformAddress;
        data = `0x${request.dataHash}${request.fileHash}`;
        estimate = await this.publicClient.estimateGas({ account: this.account, to, data, value: 0n });
      }
    } catch (error) {
      if (error instanceof ChainError) throw error;
      const name = revertName(error);
      if (name !== undefined) {
        throw new ChainError(
          "estimate-reverted",
          `Estimasi gas ditolak kontrak${name ? ` (${name})` : ""}; transaksi tidak dikirim.`,
          this.describe(error),
          name,
        );
      }
      throw new ChainError("not-sent", "Estimasi gas gagal; transaksi tidak dikirim.", this.describe(error));
    }
    return { to, data, gas: (estimate * (100n + margin)) / 100n };
  }

  /**
   * Sends one seal transaction. Returns as soon as the node accepts it (tx hash known);
   * does not wait for the receipt.
   */
  async sendSeal(request: SealRequest): Promise<SentSeal> {
    this.validate(request);
    await this.ensureChain();
    return this.sendLock(async () => {
      const { to, data, gas } = await this.estimate(request);
      let lastError: unknown;
      for (let attempt = 0; attempt < 2; attempt++) {
        let nonce: number;
        try {
          nonce = await this.publicClient.getTransactionCount({
            address: this.platformAddress,
            blockTag: "pending",
          });
        } catch (error) {
          throw new ChainError("not-sent", "Nonce wallet platform tidak bisa dibaca.", this.describe(error));
        }
        try {
          const txHash = await this.walletClient.sendTransaction({
            account: this.account,
            chain: this.chain,
            to,
            data,
            value: 0n,
            gas,
            nonce,
          });
          return { txHash, nonce, gas };
        } catch (error) {
          lastError = error;
          if (!isNonceConflict(error)) break;
        }
      }
      throw new ChainError("not-sent", "Transaksi segel tidak terkirim.", this.describe(lastError));
    });
  }

  /** Waits for the receipt. Returns null on timeout or RPC error (SPEC 5 step 8: no rollback). */
  async waitForReceipt(txHash: Hex, timeoutMs: number): Promise<ReceiptStatus> {
    try {
      const receipt = await this.publicClient.waitForTransactionReceipt({ hash: txHash, timeout: timeoutMs });
      return { status: receipt.status, blockNumber: receipt.blockNumber };
    } catch {
      return null;
    }
  }

  async getReceipt(txHash: Hex): Promise<ReceiptStatus> {
    await this.ensureChain();
    try {
      const receipt = await this.publicClient.getTransactionReceipt({ hash: txHash });
      return { status: receipt.status, blockNumber: receipt.blockNumber };
    } catch (error) {
      if (error instanceof BaseError && error.walk((e) => e instanceof TransactionReceiptNotFoundError)) return null;
      throw new ChainError("read-failed", "Receipt transaksi tidak bisa dibaca.", this.describe(error));
    }
  }

  /** True if the node still knows the transaction (mined or in its mempool). */
  async transactionKnown(txHash: Hex): Promise<boolean> {
    await this.ensureChain();
    try {
      await this.publicClient.getTransaction({ hash: txHash });
      return true;
    } catch (error) {
      if (error instanceof BaseError && error.walk((e) => e instanceof TransactionNotFoundError)) return false;
      throw new ChainError("read-failed", "Transaksi tidak bisa dibaca.", this.describe(error));
    }
  }

  /** getSeal on TERA_CONTRACT_ADDRESS (SPEC 3.6). The address never comes from user input. */
  async readContractSeal(docId: string): Promise<OnChainSeal> {
    if (!isValidDocId(docId)) throw new ChainError("invalid-input", "docId tidak valid.");
    await this.ensureChain();
    try {
      const [dataHash, fileHash, sealedAt] = await this.publicClient.readContract({
        address: this.contract(),
        abi,
        functionName: "getSeal",
        args: [docId],
      });
      return { dataHash: stripHash(dataHash), fileHash: stripHash(fileHash), sealedAt };
    } catch (error) {
      if (error instanceof ChainError) throw error;
      throw new ChainError("read-failed", "Data segel tidak bisa dibaca dari kontrak.", this.describe(error));
    }
  }

  /** Reads a tx-data seal (SPEC 3.6): sender must be PLATFORM_ADDRESS, input = dataHash ++ fileHash. */
  async readTxDataSeal(txHash: Hex): Promise<TxDataRead> {
    await this.ensureChain();
    try {
      let tx;
      try {
        tx = await this.publicClient.getTransaction({ hash: txHash });
      } catch (error) {
        if (error instanceof BaseError && error.walk((e) => e instanceof TransactionNotFoundError)) {
          return { status: "not-found" };
        }
        throw error;
      }
      if (tx.from.toLowerCase() !== this.platformAddress.toLowerCase()) return { status: "wrong-sender" };
      if (!tx.to || tx.to.toLowerCase() !== this.platformAddress.toLowerCase()) return { status: "bad-input" };
      const input = tx.input.toLowerCase();
      if (!/^0x[0-9a-f]{128}$/.test(input)) return { status: "bad-input" };
      let sealedAt: bigint | null = null;
      if (tx.blockNumber !== null) {
        const block = await this.publicClient.getBlock({ blockNumber: tx.blockNumber });
        sealedAt = block.timestamp;
      }
      return {
        status: "ok",
        dataHash: input.slice(2, 66),
        fileHash: input.slice(66, 130),
        blockNumber: tx.blockNumber,
        sealedAt,
      };
    } catch (error) {
      throw new ChainError("read-failed", "Transaksi segel tidak bisa dibaca.", this.describe(error));
    }
  }

  /** Balance of PLATFORM_ADDRESS in wei. */
  async getBalance(): Promise<bigint> {
    await this.ensureChain();
    try {
      return await this.publicClient.getBalance({ address: this.platformAddress });
    } catch (error) {
      throw new ChainError("read-failed", "Saldo wallet tidak bisa dibaca.", this.describe(error));
    }
  }

  /**
   * Upper bound of the cost of one seal right now: (node estimate + margin) x maxFeePerGas.
   * Sends nothing. Reverts are reported like sendSeal (estimate-reverted).
   */
  async estimateSealCost(request: SealRequest): Promise<{ gas: bigint; maxFeePerGas: bigint; maxCostWei: bigint }> {
    this.validate(request);
    await this.ensureChain();
    const { gas } = await this.estimate(request);
    let maxFeePerGas: bigint;
    try {
      maxFeePerGas = (await this.publicClient.estimateFeesPerGas()).maxFeePerGas;
    } catch (error) {
      throw new ChainError("read-failed", "Biaya gas tidak bisa diperkirakan.", this.describe(error));
    }
    return { gas, maxFeePerGas, maxCostWei: gas * maxFeePerGas };
  }

  /**
   * Hash of the transaction that emitted `Sealed` for docId on TERA_CONTRACT_ADDRESS, looking
   * back at most `lookbackBlocks` blocks (in chunks, for RPC range limits). Used when a seal is
   * on chain but its tx hash was never saved (process stopped right after sending).
   */
  async findSealTxHash(docId: string, lookbackBlocks: bigint): Promise<Hex | null> {
    if (!isValidDocId(docId)) throw new ChainError("invalid-input", "docId tidak valid.");
    await this.ensureChain();
    const event = getAbiItem({ abi, name: "Sealed" });
    const docKey = keccak256(stringToBytes(docId));
    const CHUNK = 2_000n;
    try {
      const latest = await this.publicClient.getBlockNumber();
      const floor = latest > lookbackBlocks ? latest - lookbackBlocks : 0n;
      for (let to = latest; to >= floor; to -= CHUNK) {
        const from = to - CHUNK + 1n > floor ? to - CHUNK + 1n : floor;
        const logs = await this.publicClient.getLogs({
          address: this.contract(),
          event,
          args: { docKey },
          fromBlock: from,
          toBlock: to,
        });
        const hit = logs.find((log) => log.args.docId === docId);
        if (hit?.transactionHash) return hit.transactionHash;
        if (from === floor) break;
      }
      return null;
    } catch (error) {
      if (error instanceof ChainError) throw error;
      throw new ChainError("read-failed", "Log segel tidak bisa dibaca.", this.describe(error));
    }
  }
}
