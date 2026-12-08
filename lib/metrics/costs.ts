/**
 * Cost breakdown, gross profit and break-even point (SPEC 16.6). Display values only: never
 * hashed, never stored as truth. Every result is an ESTIMATE ("estimasi") and must be labelled
 * so wherever it is shown.
 *
 * Integer rupiah throughout; ratios are kept as fractions and never as floats:
 * - revenue (omzet)          = sum of type 'in'
 * - cogs (HPP)               = sum of 'out' with category 'hpp'
 * - grossProfit (laba kotor) = revenue - cogs (may be negative)
 * - fixedCost (biaya tetap)  = sum of 'out' with category 'biaya_tetap'
 * - otherCost (biaya lain)   = sum of 'out' with category 'biaya_lain'
 * - uncategorized            = sum of 'out' with category null (rows from before migration 0009)
 * - netProfit (laba bersih)  = revenue - every 'out' (same as 16.1; prive is not counted, BR-10)
 * - v                        = (cogs + otherCost) / revenue (variable cost ratio)
 * - breakEven (BEP)          = fixedCost / (1 - v) = fixedCost * revenue / (revenue - cogs - otherCost),
 *                              rounded UP to a whole rupiah (the smallest revenue that covers the costs).
 *                              Only when revenue > 0, fixedCost > 0 and v < 1; otherwise null with a reason.
 * - v for display: per mille, rounded half away from zero, same integer method as 16.4.
 * Uncategorised rows are left out of cogs, fixedCost, otherCost and the BEP; they are reported
 * on their own so the screen can say the estimate is incomplete.
 */

export interface CostRow {
  type: string;
  amount: number;
  status: string;
  category?: string | null;
}

export type BreakEvenReason = "NO_REVENUE" | "NO_FIXED_COST" | "VARIABLE_COST_TOO_HIGH";

export interface CostBreakdown {
  revenue: number;
  cogs: number;
  grossProfit: number;
  fixedCost: number;
  otherCost: number;
  /** Sum and count of 'out' rows without a category, reported separately. */
  uncategorized: number;
  uncategorizedCount: number;
  /** revenue - every 'out', categorised or not (16.1). */
  netProfit: number;
  /** (cogs + otherCost) / revenue in per mille (1000 = 100%), rounded half away from zero; null when revenue = 0. */
  variableCostPermille: number | null;
  /** Break-even revenue per month in rupiah (rounded up), or null with `breakEvenReason`. */
  breakEven: number | null;
  breakEvenReason: BreakEvenReason | null;
  /** True when uncategorised rows exist: the BEP leaves them out. */
  incomplete: boolean;
  /** Always true: these numbers are estimates (SPEC 16.6). */
  estimate: true;
}

function assertAmount(amount: number): void {
  if (!Number.isSafeInteger(amount) || amount < 0) throw new Error("amount harus bilangan bulat rupiah >= 0.");
}

/** ceil(a / b) for a >= 0, b > 0, as BigInt. */
function ceilDiv(a: bigint, b: bigint): bigint {
  return (a + b - 1n) / b;
}

/** Per mille of part / whole, rounded half away from zero (whole > 0, part >= 0). */
function permille(part: number, whole: number): number {
  const a = BigInt(part) * 1000n;
  const b = BigInt(whole);
  return Number((2n * a + b) / (2n * b));
}

export function costBreakdown(rows: readonly CostRow[]): CostBreakdown {
  let revenue = 0;
  let cogs = 0;
  let fixedCost = 0;
  let otherCost = 0;
  let uncategorized = 0;
  let uncategorizedCount = 0;
  let totalOut = 0;

  for (const row of rows) {
    if (row.status !== "confirmed") continue;
    assertAmount(row.amount);
    if (row.type === "in") {
      revenue += row.amount;
      continue;
    }
    if (row.type === "prive") continue;
    if (row.type !== "out") throw new Error(`Jenis transaksi tidak dikenal: ${row.type}`);
    totalOut += row.amount;
    const category = row.category ?? null;
    if (category === "hpp") cogs += row.amount;
    else if (category === "biaya_tetap") fixedCost += row.amount;
    else if (category === "biaya_lain") otherCost += row.amount;
    else if (category === null) {
      uncategorized += row.amount;
      uncategorizedCount++;
    } else throw new Error(`Kategori pengeluaran tidak dikenal: ${category}`);
  }

  for (const n of [revenue, totalOut]) {
    if (!Number.isSafeInteger(n)) throw new Error("Total di luar batas bilangan bulat aman.");
  }

  const variable = cogs + otherCost;
  let breakEven: number | null = null;
  let breakEvenReason: BreakEvenReason | null = null;
  if (revenue <= 0) breakEvenReason = "NO_REVENUE";
  else if (fixedCost <= 0) breakEvenReason = "NO_FIXED_COST";
  else if (variable >= revenue) breakEvenReason = "VARIABLE_COST_TOO_HIGH";
  else {
    const value = ceilDiv(BigInt(fixedCost) * BigInt(revenue), BigInt(revenue - variable));
    if (value > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error("BEP di luar batas bilangan bulat aman.");
    breakEven = Number(value);
  }

  return {
    revenue,
    cogs,
    grossProfit: revenue - cogs,
    fixedCost,
    otherCost,
    uncategorized,
    uncategorizedCount,
    netProfit: revenue - totalOut,
    variableCostPermille: revenue > 0 ? permille(variable, revenue) : null,
    breakEven,
    breakEvenReason,
    incomplete: uncategorizedCount > 0,
    estimate: true,
  };
}
