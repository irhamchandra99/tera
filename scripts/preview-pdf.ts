/**
 * npm run pdf:preview: writes three sample report PDFs to tmp-preview/ with the same PDF code
 * the seal flow uses (buildBasicReportPdf with `details`, lib/pdf). Made-up data only: no
 * blockchain, no database, no keys, no .env. Files are local previews, never sealed.
 *   tmp-preview/laporan-campuran-40.pdf   about 40 mixed transactions (some sample)
 *   tmp-preview/laporan-300-transaksi.pdf 300 transactions (many pages)
 *   tmp-preview/laporan-kosong.pdf        a month without transactions (BEP: no revenue)
 * Every expense has a category, so the "Analisis biaya (estimasi)" section shows HPP and BEP.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { cashFlow } from "@/lib/metrics/cash";
import { channelSummary } from "@/lib/metrics/series";
import { periodTotals } from "@/lib/metrics/totals";
import { buildBasicReportPdf } from "@/lib/pdf/basic";
import type { ReportTransaction } from "@/lib/pdf/monthly";

const OUT_DIR = resolve("tmp-preview");
const BASE_URL = "http://localhost:3000";
const DATA_HASH = "3f9a".repeat(16); // sample value, not a real seal
const ITEMS = ["Es teh manis", "Kopi susu gula aren", "Beli gula pasir 5 kg", "Gelas plastik", "Tas anyaman pandan", "Bayar listrik", "Ongkos kirim", "Ambil untuk keperluan rumah"];
const CHANNELS = ["cash", "qris", "transfer"];
/** Expense category per item (SPEC 3.0 version 4.0): every 'out' row gets one. */
const CATEGORY_OF: Record<string, string> = {
  "Beli gula pasir 5 kg": "hpp",
  "Gelas plastik": "hpp",
  "Bayar listrik": "biaya_tetap",
  "Ongkos kirim": "biaya_lain",
};

/** Deterministic pseudo-random numbers so every run gives the same PDFs. */
function seeded(seed: number) {
  let x = seed;
  return () => {
    x = (x * 1_103_515_245 + 12_345) % 2_147_483_648;
    return x / 2_147_483_648;
  };
}

function makeTransactions(period: string, count: number, seed: number, withSample: boolean): ReportTransaction[] {
  const rand = seeded(seed);
  const days = new Date(Date.UTC(Number(period.slice(0, 4)), Number(period.slice(5, 7)), 0)).getUTCDate();
  return Array.from({ length: count }, (_, i) => {
    const r = rand();
    const type = r < 0.6 ? "in" : r < 0.9 ? "out" : "prive";
    const item = type === "prive" ? (ITEMS[7] as string) : (ITEMS[Math.floor(rand() * 7)] as string);
    return {
      trx_date: `${period}-${String(1 + Math.floor(rand() * days)).padStart(2, "0")}`,
      type,
      channel: CHANNELS[Math.floor(rand() * 3)] as string,
      category: type === "out" ? (CATEGORY_OF[item] ?? "hpp") : null,
      item: i === 3 ? "Pesanan katering acara keluarga besar dengan menu nasi kotak, kue basah, dan minuman untuk seratus orang" : item,
      quantity: type === "in" ? 1 + Math.floor(rand() * 12) : null,
      amount: (5 + Math.floor(rand() * 200)) * 1_000,
      note: i % 9 === 0 ? "catatan contoh" : null,
      source: withSample && i % 4 === 0 ? "sample" : "manual",
    };
  });
}

async function writeReport(file: string, docId: string, period: string, transactions: ReportTransaction[], openingCash: number) {
  const confirmed = transactions.map((t) => ({ ...t, status: "confirmed" }));
  const pdf = await buildBasicReportPdf({
    kind: "monthly",
    docId,
    businessName: "Kedai & Kriya Senja (contoh pratinjau)",
    period,
    coveredUntil: null,
    dataHash: DATA_HASH,
    sealDate: "2026-12-07",
    verifyUrl: `${BASE_URL}/v/${docId}`,
    sample: transactions.some((t) => t.source === "sample"),
    totals: periodTotals(confirmed),
    details: {
      network: "Ethereum Sepolia (chain id 11155111)",
      contractAddress: "0xc29B65A9d5a1a75b5Fe8bB01e23Eb85242b2B92C",
      openingCash,
      closingCash: openingCash + cashFlow(confirmed),
      channels: channelSummary(confirmed),
      transactions,
    },
  });
  const path = join(OUT_DIR, file);
  writeFileSync(path, pdf);
  console.log(`${path} (${(pdf.byteLength / 1024).toFixed(1)} KB)`);
}

async function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  await writeReport("laporan-campuran-40.pdf", "TERA-PREVIEW1", "2026-10", makeTransactions("2026-10", 40, 7, true), 2_500_000);
  await writeReport("laporan-300-transaksi.pdf", "TERA-PREVIEW2", "2026-11", makeTransactions("2026-11", 300, 11, false), 1_000_000);
  await writeReport("laporan-kosong.pdf", "TERA-PREVIEW3", "2026-09", [], 750_000);
}

main().catch((error: unknown) => {
  console.error(`Pratinjau gagal: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
