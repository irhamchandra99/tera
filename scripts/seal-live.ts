/**
 * npm run seal:live: seals ONE real report on Sepolia through the same seal service the route
 * uses (buildSealRuntime + SealService.sealMonthly), for the demo account and period 2026-01.
 *
 * - Refuses to run unless the RPC node answers chain id 11155111 (Sepolia).
 * - Before sending it shows the wallet address, balance, and estimated maximum cost, never the
 *   key, and waits for the operator to type SEGEL.
 * - Afterwards it shows docId, tx hash, the Etherscan link, and getSeal next to the stored
 *   hashes. Run it again to reconcile a report left pending; `-- --resend` asks for
 *   "Batalkan dan kirim ulang" (SPEC 5.2) after the timeout.
 *
 * Needs .env.local with the seal variables, DATABASE_URL, Supabase keys, and DEMO_EMAIL
 * (npm run db:seed). Real transaction, real (testnet) gas.
 */
import { existsSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { formatEther, formatGwei } from "viem";
import { describeError } from "@/lib/chain/errors";
import type { ChainGateway } from "@/lib/chain/gateway";
import { generateDocId } from "@/lib/seal/doc-id";
import { SealError } from "@/lib/seal/errors";
import { buildSealRuntime, checkSealEnv } from "@/lib/seal/server";
import { toView, type SealOutcome } from "@/lib/seal/service";
import { closePool, getPool } from "@/lib/supabase/pg";

const PERIOD = "2026-01";
const ETHERSCAN = "https://sepolia.etherscan.io/tx/";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const env = process.env;
const resend = process.argv.includes("--resend");

function secrets(): string[] {
  const key = env.PLATFORM_PRIVATE_KEY ?? "";
  return [key, key.replace(/^0x/i, ""), env.SEPOLIA_RPC_URL ?? "", env.DATABASE_URL ?? "", env.SUPABASE_SERVICE_ROLE_KEY ?? ""].filter(
    (s) => s.length >= 8,
  );
}

function line(label: string, value: string): void {
  console.log(`  ${label.padEnd(22)} ${value}`);
}

function fail(message: string): never {
  console.error(`\nDibatalkan: ${message}`);
  process.exitCode = 1;
  throw new Error("__exit__");
}

async function main(): Promise<void> {
  console.log("Tera: segel nyata di Sepolia (npm run seal:live)\n");

  const problems = checkSealEnv(env);
  if (!env.DEMO_EMAIL) problems.push("DEMO_EMAIL belum diisi (jalankan npm run db:seed).");
  if (problems.length > 0) fail(`konfigurasi belum benar:\n- ${problems.join("\n- ")}`);

  const runtime = buildSealRuntime(env);
  const { chain, service, store, settings } = runtime;

  // Refuses any chain but Sepolia (11155111); nothing is read or sent before this check.
  try {
    await chain.ensureChain();
  } catch (error) {
    fail(error instanceof Error ? error.message : "node blockchain tidak bisa diperiksa.");
  }

  const { rows } = await getPool().query<{ id: string }>("select id from auth.users where lower(email) = lower($1)", [
    env.DEMO_EMAIL,
  ]);
  const userId = rows[0]?.id;
  if (!userId) fail("akun demo tidak ditemukan (DEMO_EMAIL).");
  const business = await store.findBusinessByOwner(userId);
  if (!business) fail("akun demo belum punya usaha.");

  const existing = await store.getReport(business.id, PERIOD);
  if (existing?.status === "sealed") {
    console.log(`Periode ${PERIOD} sudah disegel sebelumnya. Tidak ada yang dikirim.`);
    await showResult({ status: "sealed", report: toView(existing) }, chain);
    return;
  }

  const transactions = await store.listConfirmedTransactions(business.id, PERIOD);
  const balance = await chain.getBalance();
  const estimate = await chain.estimateSealCost({
    mode: settings.mode,
    docId: generateDocId(),
    dataHash: "a".repeat(64),
    fileHash: "b".repeat(64),
  });

  console.log("Ringkasan sebelum mengirim");
  line("Jaringan", `Sepolia (chain id ${chain.config.chainId})`);
  line("Mode segel", settings.mode);
  if (settings.mode === "contract") line("Kontrak", chain.config.contractAddress ?? "-");
  line("Wallet platform", chain.platformAddress);
  line("Saldo", `${formatEther(balance)} ETH`);
  line("Gas (estimasi+margin)", `${estimate.gas} (margin ${chain.config.gasMarginPercent}%)`);
  line("maxFeePerGas", `${formatGwei(estimate.maxFeePerGas)} gwei`);
  line("Biaya maksimum", `${formatEther(estimate.maxCostWei)} ETH`);
  line("Usaha", business.name);
  line("Periode", PERIOD);
  line("Transaksi confirmed", String(transactions.length));
  line("URL di PDF dan QR", `${settings.appBaseUrl}/v/<docId>`);
  if (existing) line("Laporan pending", `${existing.docId}${resend ? " (kirim ulang diminta)" : " (akan direkonsiliasi)"}`);
  console.log("");
  if (balance < estimate.maxCostWei) console.log("Peringatan: saldo lebih kecil dari biaya maksimum; transaksi bisa gagal.\n");
  if (transactions.length === 0 && !existing) fail(`tidak ada transaksi confirmed pada ${PERIOD}.`);

  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question("Ketik SEGEL untuk mengirim transaksi nyata ke Sepolia (lainnya membatalkan): ");
  rl.close();
  if (answer.trim() !== "SEGEL") fail("konfirmasi tidak diberikan.");

  console.log("\nMenyegel lewat layanan segel yang sama dengan route...");
  const outcome = await service.sealMonthly(business, userId, PERIOD, { resend });
  await showResult(outcome, chain);
}

async function showResult(outcome: SealOutcome, chain: ChainGateway): Promise<void> {
  const r = outcome.report;
  console.log(`\nStatus: ${outcome.status}`);
  if (outcome.status === "pending") console.log(outcome.message);
  line("docId", r.docId);
  line("tx hash", r.txHash ?? "-");
  if (r.txHash) line("Etherscan", `${ETHERSCAN}${r.txHash}`);
  line("dataHash (tersimpan)", r.dataHash ?? "-");
  line("fileHash (tersimpan)", r.fileHash ?? "-");

  if (r.sealMode === "contract") {
    const onChain = await chain.readContractSeal(r.docId);
    console.log("\ngetSeal di TeraRegistry:");
    line("dataHash", onChain.dataHash);
    line("fileHash", onChain.fileHash);
    line("sealedAt", onChain.sealedAt === 0n ? "0 (belum tercatat)" : new Date(Number(onChain.sealedAt) * 1000).toISOString());
    const match = onChain.sealedAt !== 0n && onChain.dataHash === r.dataHash && onChain.fileHash === r.fileHash;
    line("Hasil", match ? "COCOK dengan laporan tersimpan" : "TIDAK COCOK atau belum tercatat");
  } else if (r.txHash) {
    const read = await chain.readTxDataSeal(r.txHash as `0x${string}`);
    console.log("\nData transaksi (mode tx-data):");
    if (read.status !== "ok") {
      line("Hasil", read.status);
    } else {
      line("dataHash", read.dataHash);
      line("fileHash", read.fileHash);
      const match = read.dataHash === r.dataHash && read.fileHash === r.fileHash;
      line("Hasil", match ? "COCOK dengan laporan tersimpan" : "TIDAK COCOK");
    }
  }
}

main()
  .catch((error: unknown) => {
    if (error instanceof Error && error.message === "__exit__") return;
    process.exitCode = 1;
    if (error instanceof SealError) {
      console.error(`\nSegel gagal [${error.code}]: ${error.message}`);
      return;
    }
    console.error(`\nGalat: ${describeError(error, secrets())}`);
  })
  .finally(() => closePool());
