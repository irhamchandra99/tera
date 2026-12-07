/**
 * Period totals (SPEC 16.1). Display values only: never hashed, never stored as truth.
 * Integer rupiah. Prive is not an expense and does not reduce net profit (BR-10).
 */

export interface TotalsRow {
  type: string;
  amount: number;
  status: string;
}

export interface PeriodTotals {
  totalIn: number;
  totalOut: number;
  totalPrive: number;
  /** totalIn - totalOut; may be negative. */
  netProfit: number;
  transactionCount: number;
}

export function periodTotals(rows: readonly TotalsRow[]): PeriodTotals {
  let totalIn = 0;
  let totalOut = 0;
  let totalPrive = 0;
  let transactionCount = 0;
  for (const row of rows) {
    if (row.status !== "confirmed") continue;
    if (!Number.isSafeInteger(row.amount) || row.amount < 0) {
      throw new Error("amount harus bilangan bulat rupiah >= 0.");
    }
    transactionCount++;
    if (row.type === "in") totalIn += row.amount;
    else if (row.type === "out") totalOut += row.amount;
    else if (row.type === "prive") totalPrive += row.amount;
    else throw new Error(`Jenis transaksi tidak dikenal: ${row.type}`);
  }
  const netProfit = totalIn - totalOut;
  for (const v of [totalIn, totalOut, totalPrive, netProfit]) {
    if (!Number.isSafeInteger(v)) throw new Error("Total melewati batas bilangan bulat aman.");
  }
  return { totalIn, totalOut, totalPrive, netProfit, transactionCount };
}
