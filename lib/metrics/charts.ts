/**
 * Pure data for the dashboard charts added in step B2 (SPEC 16.2, 16.6). Display values only:
 * never hashed, never stored. Every cost figure comes from `costBreakdown` (lib/metrics/costs.ts);
 * nothing here recomputes HPP or BEP with a second formula. Integer rupiah; ratios with BigInt.
 */
import { cashBalance, type CashRow } from "./cash";
import type { CostBreakdown } from "./costs";
import { shiftMonth } from "./dates";
import { growth } from "./growth";

// ------------------------------------------------------------------ cash balance per month

export interface MonthCash {
  period: string;
  /** Balance at the end of the month (or today for the running month); null for a future month. */
  closing: number | null;
  /** True for the running month: the balance is "until today". */
  untilToday: boolean;
}

function lastDayOf(period: string): string {
  const [y, m] = period.split("-").map(Number) as [number, number];
  return `${period}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`;
}

/**
 * Closing cash balance of `count` months ending at `endPeriod` (oldest first):
 * opening_cash + cumulative (pemasukan - pengeluaran - prive) up to the month's last day (SPEC 16.2).
 * `rows` must hold every confirmed transaction of the business, not only those months.
 */
export function monthlyCashBalances(
  openingCash: number,
  rows: readonly CashRow[],
  endPeriod: string,
  today: string,
  count = 12,
): MonthCash[] {
  const out: MonthCash[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const period = shiftMonth(endPeriod, -i);
    const first = `${period}-01`;
    const last = lastDayOf(period);
    if (today < first) {
      out.push({ period, closing: null, untilToday: false });
      continue;
    }
    const untilToday = today <= last;
    out.push({ period, closing: cashBalance(openingCash, rows, untilToday ? today : last), untilToday });
  }
  return out;
}

// ------------------------------------------------------------------ expense composition

export type CompositionKey = "hpp" | "biaya_tetap" | "biaya_lain" | "uncategorized";

export interface CompositionItem {
  key: CompositionKey;
  amount: number;
  /** Share of all expenses in per mille, rounded half away from zero; null when there is no expense. */
  permille: number | null;
}

export interface Composition {
  /** Every 'out' of the period, categorised or not. */
  total: number;
  /** hpp, biaya_tetap, biaya_lain always; "uncategorized" only when such rows exist. */
  items: CompositionItem[];
}

function permille(part: number, whole: number): number | null {
  if (whole <= 0) return null;
  const a = BigInt(part) * 1000n;
  const b = BigInt(whole);
  return Number((2n * a + b) / (2n * b));
}

export function costComposition(c: CostBreakdown): Composition {
  const total = c.cogs + c.fixedCost + c.otherCost + c.uncategorized;
  const items: CompositionItem[] = [
    { key: "hpp", amount: c.cogs, permille: permille(c.cogs, total) },
    { key: "biaya_tetap", amount: c.fixedCost, permille: permille(c.fixedCost, total) },
    { key: "biaya_lain", amount: c.otherCost, permille: permille(c.otherCost, total) },
  ];
  if (c.uncategorizedCount > 0) items.push({ key: "uncategorized", amount: c.uncategorized, permille: permille(c.uncategorized, total) });
  return { total, items };
}

// ------------------------------------------------------------------ revenue vs break-even

export interface BreakEvenPosition {
  status: "above" | "below" | "equal";
  /** revenue - BEP (rupiah, may be negative). */
  diff: number;
  /** diff / BEP in tenths of a percent, rounded half away from zero (same method as 16.4). */
  percentX10: number;
  /** "+16,7%" */
  label: string;
}

/** Where this month's revenue stands against the BEP; null when the BEP is null. */
export function breakEvenPosition(c: CostBreakdown): BreakEvenPosition | null {
  if (c.breakEven === null) return null;
  const g = growth(c.revenue, c.breakEven, true);
  if (g.kind === "none") return null; // unreachable: BEP > 0 whenever it exists
  return { status: g.diff > 0 ? "above" : g.diff < 0 ? "below" : "equal", diff: g.diff, percentX10: g.percentX10, label: g.label };
}

// ------------------------------------------------------------------ break-even chart

export interface ChartPoint {
  x: number;
  y: number;
}

export interface BreakEvenChart {
  /** Right end of the revenue axis: ceil(1.5 x max(revenue, BEP)). */
  xMax: number;
  /** Top of the value axis: the larger of both lines at xMax. */
  yMax: number;
  /** Revenue line y = x. */
  revenueLine: [ChartPoint, ChartPoint];
  /** Total cost line y = fixedCost + v x x, with v = (cogs + otherCost) / revenue. */
  costLine: [ChartPoint, ChartPoint];
  /** Where both lines meet: (BEP, BEP). */
  breakEven: ChartPoint;
  /** This month: revenue on both lines. */
  current: { x: number; revenueY: number; costY: number };
}

/** Total cost at revenue x: fixedCost + round(variable x x / revenue), half up (display only). */
function costAt(c: CostBreakdown, x: number): number {
  const variable = BigInt(c.cogs + c.otherCost);
  const r = BigInt(c.revenue);
  return c.fixedCost + Number((2n * variable * BigInt(x) + r) / (2n * r));
}

/** Points for the BEP chart; null when the BEP is null (the chart is hidden). */
export function breakEvenChart(c: CostBreakdown): BreakEvenChart | null {
  if (c.breakEven === null) return null;
  const top = Math.max(c.revenue, c.breakEven);
  const xMax = Number((3n * BigInt(top) + 1n) / 2n); // ceil(1.5 x top)
  const costEnd = costAt(c, xMax);
  return {
    xMax,
    yMax: Math.max(xMax, costEnd),
    revenueLine: [
      { x: 0, y: 0 },
      { x: xMax, y: xMax },
    ],
    costLine: [
      { x: 0, y: c.fixedCost },
      { x: xMax, y: costEnd },
    ],
    breakEven: { x: c.breakEven, y: c.breakEven },
    current: { x: c.revenue, revenueY: c.revenue, costY: costAt(c, c.revenue) },
  };
}
