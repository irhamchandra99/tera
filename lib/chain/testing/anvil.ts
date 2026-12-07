/**
 * Test helper: starts a local anvil node and deploys TeraRegistry from the Foundry build
 * output (contracts/out). Tests only; never used by the app.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:net";
import { homedir } from "node:os";
import { join } from "node:path";
import {
  createPublicClient,
  createWalletClient,
  http,
  type Address,
  type Hex,
  type LocalAccount,
  type PublicClient,
} from "viem";
import { foundry } from "viem/chains";
import { abi } from "../abi";

const ARTIFACT = join(process.cwd(), "contracts", "out", "TeraRegistry.sol", "TeraRegistry.json");

/** Path of the anvil binary, or null when Foundry is not installed. */
export function findAnvil(): string | null {
  if (process.env.ANVIL_BIN) return process.env.ANVIL_BIN;
  const exe = process.platform === "win32" ? "anvil.exe" : "anvil";
  const local = join(homedir(), ".foundry", "bin", exe);
  if (existsSync(local)) return local;
  const dirs = (process.env.PATH ?? "").split(process.platform === "win32" ? ";" : ":");
  for (const dir of dirs) {
    if (dir && existsSync(join(dir, exe))) return join(dir, exe);
  }
  return null;
}

export function hasArtifact(): boolean {
  return existsSync(ARTIFACT);
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      server.close(() => (typeof address === "object" && address ? resolve(address.port) : reject(new Error("no port"))));
    });
  });
}

export interface Anvil {
  url: string;
  client: PublicClient;
  rpc<T = unknown>(method: string, params?: unknown[]): Promise<T>;
  stop(): Promise<void>;
}

export async function startAnvil(bin: string): Promise<Anvil> {
  const port = await freePort();
  const child: ChildProcess = spawn(bin, ["--port", String(port), "--chain-id", "31337", "--silent"], {
    stdio: "ignore",
    windowsHide: true,
  });
  const url = `http://127.0.0.1:${port}`;
  const client = createPublicClient({ chain: foundry, transport: http(url) }) as PublicClient;

  let id = 0;
  async function rpc<T>(method: string, params: unknown[] = []): Promise<T> {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }),
    });
    const body = (await res.json()) as { result?: T; error?: { message: string } };
    if (body.error) throw new Error(`${method}: ${body.error.message}`);
    return body.result as T;
  }

  const deadline = Date.now() + 15_000;
  for (;;) {
    try {
      await rpc("eth_chainId");
      break;
    } catch {
      if (Date.now() > deadline) {
        child.kill();
        throw new Error("anvil tidak menyala dalam 15 detik.");
      }
      await new Promise((r) => setTimeout(r, 150));
    }
  }

  return {
    url,
    client,
    rpc,
    stop: () =>
      new Promise<void>((resolve) => {
        if (child.exitCode !== null) return resolve();
        child.once("exit", () => resolve());
        child.kill();
      }),
  };
}

export async function fund(anvil: Anvil, address: Address): Promise<void> {
  await anvil.rpc("anvil_setBalance", [address, "0x8AC7230489E80000"]); // 10 ETH
}

/** Deploys TeraRegistry with `owner` as initialOwner, sent from `deployer`. */
export async function deployRegistry(anvil: Anvil, deployer: LocalAccount, owner: Address): Promise<Address> {
  const artifact = JSON.parse(readFileSync(ARTIFACT, "utf8")) as { bytecode: { object: Hex } };
  const wallet = createWalletClient({ chain: foundry, transport: http(anvil.url), account: deployer });
  const hash = await wallet.deployContract({ abi, bytecode: artifact.bytecode.object, args: [owner] });
  const receipt = await anvil.client.waitForTransactionReceipt({ hash });
  if (!receipt.contractAddress) throw new Error("Deploy TeraRegistry gagal.");
  return receipt.contractAddress;
}
