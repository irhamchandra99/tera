/**
 * Unit tests for the chain gateway with a fake JSON-RPC transport (no network).
 * SPEC 3.5: gas from the node estimate plus margin, no send when the estimate reverts,
 * one nonce retry, chain id check, and secrets never in errors.
 */
import { custom, keccak256, parseTransaction, toFunctionSelector, type Hex } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { describe, expect, it } from "vitest";
import { loadChainEnv } from "./config";
import { ChainError } from "./errors";
import { ChainGateway } from "./gateway";

const KEY = generatePrivateKey();
const account = privateKeyToAccount(KEY);
const CONTRACT = "0xc29B65A9d5a1a75b5Fe8bB01e23Eb85242b2B92C";
const RPC_URL = "https://sepolia.example.invalid/v3/very-secret-api-key-123";
const DATA = "a".repeat(64);
const FILE = "b".repeat(64);
const DOC = "TERA-UNIT0001";

class RpcFailure extends Error {
  code: number;
  data?: Hex;
  constructor(code: number, message: string, data?: Hex) {
    super(message);
    this.code = code;
    this.data = data;
  }
}

interface FakeOptions {
  chainId?: number;
  estimate?: bigint | (() => never);
  /** One entry per eth_sendRawTransaction call: null = accept, Error = reject. */
  sendResults?: (Error | null)[];
}

function fakeNode(opts: FakeOptions = {}) {
  const calls: string[] = [];
  const raws: Hex[] = [];
  let nonce = 7;
  const sendResults = [...(opts.sendResults ?? [])];
  const transport = custom({
    async request({ method, params }: { method: string; params?: unknown[] }) {
      calls.push(method);
      switch (method) {
        case "eth_chainId":
          return `0x${(opts.chainId ?? 11155111).toString(16)}`;
        case "eth_fillTransaction":
          throw new RpcFailure(-32601, "the method eth_fillTransaction does not exist");
        case "eth_getTransactionCount":
          return `0x${(nonce++).toString(16)}`;
        case "eth_getBlockByNumber":
          return {
            number: "0x10",
            hash: `0x${"1".repeat(64)}`,
            parentHash: `0x${"2".repeat(64)}`,
            timestamp: "0x6750a000",
            baseFeePerGas: "0x3b9aca00",
            gasLimit: "0x1c9c380",
            gasUsed: "0x0",
            transactions: [],
          };
        case "eth_maxPriorityFeePerGas":
          return "0x3b9aca00";
        case "eth_estimateGas":
          if (typeof opts.estimate === "function") opts.estimate();
          return `0x${(opts.estimate ?? 100_000n).toString(16)}`;
        case "eth_sendRawTransaction": {
          const raw = (params as Hex[])[0] as Hex;
          raws.push(raw);
          const outcome = sendResults.shift() ?? null;
          if (outcome) throw outcome;
          return keccak256(raw);
        }
        default:
          throw new RpcFailure(-32601, `unexpected ${method}`);
      }
    },
  });
  return { transport, calls, raws };
}

function gateway(node: ReturnType<typeof fakeNode>, env: Record<string, string> = {}) {
  const loaded = loadChainEnv({
    SEAL_MODE: "contract",
    SEPOLIA_RPC_URL: RPC_URL,
    PLATFORM_PRIVATE_KEY: KEY,
    PLATFORM_ADDRESS: account.address,
    TERA_CONTRACT_ADDRESS: CONTRACT,
    ...env,
  });
  return new ChainGateway(loaded, { transport: node.transport, pollingIntervalMs: 10 });
}

const request = { mode: "contract" as const, docId: DOC, dataHash: DATA, fileHash: FILE };

async function rejection(p: Promise<unknown>): Promise<ChainError> {
  const error = await p.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(ChainError);
  return error as ChainError;
}

describe("gas dari estimasi node + SEAL_GAS_MARGIN_PERCENT", () => {
  it.each([
    [100_000n, "20", 120_000n],
    [100_000n, "", 120_000n],
    [100_000n, "0", 100_000n],
    [100_001n, "35", 135_001n],
    [352_915n, "20", 423_498n],
  ])("estimasi %s dengan margin '%s' menjadi gas %s", async (estimate, margin, expected) => {
    const node = fakeNode({ estimate });
    const sent = await gateway(node, { SEAL_GAS_MARGIN_PERCENT: margin }).sendSeal(request);
    expect(sent.gas).toBe(expected);
    const tx = parseTransaction(node.raws[0] as Hex);
    expect(tx.gas).toBe(expected);
    expect(tx.nonce).toBe(sent.nonce);
    expect(tx.to?.toLowerCase()).toBe(CONTRACT.toLowerCase());
    expect(tx.chainId).toBe(11155111);
  });

  it("mode tx-data: ke dan dari PLATFORM_ADDRESS, nol ETH, data = 0x + dataHash + fileHash", async () => {
    const node = fakeNode();
    await gateway(node).sendSeal({ ...request, mode: "tx-data" });
    const tx = parseTransaction(node.raws[0] as Hex);
    expect(tx.to?.toLowerCase()).toBe(account.address.toLowerCase());
    expect(tx.value ?? 0n).toBe(0n);
    expect(tx.data).toBe(`0x${DATA}${FILE}`);
  });

  it("estimasi revert AlreadySealed: tidak ada eth_sendRawTransaction", async () => {
    const selector = toFunctionSelector("AlreadySealed()");
    const node = fakeNode({
      estimate: () => {
        throw new RpcFailure(3, "execution reverted", selector);
      },
    });
    const error = await rejection(gateway(node).sendSeal(request));
    expect(error.kind).toBe("estimate-reverted");
    expect(error.revertName).toBe("AlreadySealed");
    expect(node.calls).not.toContain("eth_sendRawTransaction");
  });

  it("estimasi gagal karena jaringan: tidak dikirim", async () => {
    const node = fakeNode({
      estimate: () => {
        throw new Error("socket hang up");
      },
    });
    const error = await rejection(gateway(node).sendSeal(request));
    expect(error.kind).toBe("not-sent");
    expect(node.calls).not.toContain("eth_sendRawTransaction");
  });
});

describe("nonce (SPEC 3.5)", () => {
  it("nonce too low: ambil nonce baru dan kirim ulang satu kali", async () => {
    const node = fakeNode({ sendResults: [new RpcFailure(-32000, "nonce too low"), null] });
    const sent = await gateway(node).sendSeal(request);
    expect(node.raws).toHaveLength(2);
    const [first, second] = node.raws.map((r) => parseTransaction(r));
    expect(second?.nonce).toBe((first?.nonce ?? 0) + 1);
    expect(sent.nonce).toBe(second?.nonce);
  });

  it("replacement transaction underpriced juga dicoba ulang satu kali", async () => {
    const node = fakeNode({ sendResults: [new RpcFailure(-32000, "replacement transaction underpriced"), null] });
    await gateway(node).sendSeal(request);
    expect(node.raws).toHaveLength(2);
  });

  it("masih bentrok setelah satu kali ulang: dianggap tidak terkirim", async () => {
    const node = fakeNode({
      sendResults: [new RpcFailure(-32000, "nonce too low"), new RpcFailure(-32000, "nonce too low"), null],
    });
    const error = await rejection(gateway(node).sendSeal(request));
    expect(error.kind).toBe("not-sent");
    expect(node.raws).toHaveLength(2);
  });

  it("galat selain nonce tidak dicoba ulang", async () => {
    const node = fakeNode({ sendResults: [new RpcFailure(-32000, "insufficient funds for gas * price + value")] });
    const error = await rejection(gateway(node).sendSeal(request));
    expect(error.kind).toBe("not-sent");
    expect(node.raws).toHaveLength(1);
  });

  it("pengiriman diserialkan oleh sendLock", async () => {
    const order: string[] = [];
    let locked = false;
    const node = fakeNode();
    const loaded = loadChainEnv({
      SEPOLIA_RPC_URL: RPC_URL,
      PLATFORM_PRIVATE_KEY: KEY,
      PLATFORM_ADDRESS: account.address,
      TERA_CONTRACT_ADDRESS: CONTRACT,
    });
    const chain = new ChainGateway(loaded, {
      transport: node.transport,
      sendLock: async (fn) => {
        while (locked) await new Promise((r) => setTimeout(r, 1));
        locked = true;
        order.push("lock");
        try {
          return await fn();
        } finally {
          order.push("unlock");
          locked = false;
        }
      },
    });
    const results = await Promise.all([
      chain.sendSeal(request),
      chain.sendSeal({ ...request, docId: "TERA-UNIT0002" }),
    ]);
    expect(order).toEqual(["lock", "unlock", "lock", "unlock"]);
    expect(results[0]?.nonce).not.toBe(results[1]?.nonce);
  });
});

describe("chain id dan validasi masukan", () => {
  it("menolak node yang bukan Sepolia, tanpa estimasi atau pengiriman", async () => {
    const node = fakeNode({ chainId: 1 });
    const error = await rejection(gateway(node).sendSeal(request));
    expect(error.kind).toBe("wrong-chain");
    expect(node.calls).toEqual(["eth_chainId"]);
  });

  it("menolak docId dan hash tidak valid sebelum memanggil RPC", async () => {
    const node = fakeNode();
    const chain = gateway(node);
    for (const docId of ["TERA-abcdefgh", "TERA-ABCDEFG", "TERA-ABCDEFGH1", " TERA-ABCDEFGH", ""]) {
      expect((await rejection(chain.sendSeal({ ...request, docId }))).kind).toBe("invalid-input");
      expect((await rejection(chain.readContractSeal(docId))).kind).toBe("invalid-input");
    }
    for (const hash of ["0".repeat(64), "A".repeat(64), "a".repeat(63)]) {
      expect((await rejection(chain.sendSeal({ ...request, dataHash: hash }))).kind).toBe("invalid-input");
      expect((await rejection(chain.sendSeal({ ...request, fileHash: hash }))).kind).toBe("invalid-input");
    }
    expect(node.calls).toEqual([]);
  });
});

describe("rahasia tidak bocor", () => {
  it("kunci privat dan URL RPC disensor dari pesan galat", async () => {
    const leak = `boom ${KEY} ${KEY.slice(2).toUpperCase()} via ${RPC_URL}`;
    const node = fakeNode({
      sendResults: [new Error(leak)],
    });
    const error = await rejection(gateway(node).sendSeal(request));
    const text = `${error.message} ${error.detail} ${error.stack ?? ""} ${JSON.stringify(error)}`.toLowerCase();
    expect(text).not.toContain(KEY.slice(2).toLowerCase());
    expect(text).not.toContain("very-secret-api-key-123");
    expect(error.detail).toContain("<redacted>");
    expect((error as { cause?: unknown }).cause).toBeUndefined();
  });
});
