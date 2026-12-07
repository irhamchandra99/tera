/**
 * Cash balance (SPEC 16.2). Display values only: never hashed, never stored.
 * arusKas = pemasukan - pengeluaran - prive; saldoKas(t) = opening_cash + arusKas(trx_date <= t).
 * Only confirmed transactions count. Dates are YYYY-MM-DD strings (Asia/Jakarta).
 */

export interface CashRow {
  type: string;
  amount: number;
  status: string;
  trx_date: string;
}

/** pemasukan - pengeluaran - prive over the given rows (confirmed only). */
export function cashFlow(rows: readonly CashRow[]): number {
  let flow = 0;
  for (const r of rows) {
    if (r.status !== "confirmed") continue;
    if (!Number.isSafeInteger(r.amount) || r.amount < 0) throw new Error("amount harus bilangan bulat rupiah >= 0.");
    if (r.type === "in") flow += r.amount;
    else if (r.type === "out" || r.type === "prive") flow -= r.amount;
    else throw new Error(`Jenis transaksi tidak dikenal: ${r.type}`);
  }
  return flow;
}

/** saldoKas(t): opening cash plus the cash flow of every row dated on or before `until`. */
export function cashBalance(openingCash: number, rows: readonly CashRow[], until: string): number {
  return openingCash + cashFlow(rows.filter((r) => r.trx_date <= until));
}

export interface PeriodCash {
  /** Balance on the day before the period's first day. */
  opening: number;
  /** Balance on the period's last day, or today for the running period. */
  closing: number;
  /** True when `closing` is "until today" (running period). */
  closingIsToday: boolean;
}

/**
 * Opening and closing balance for a period (SPEC 16.2). `rows` must contain every confirmed
 * transaction up to the period's end (not only the period's own rows).
 */
export function periodCash(
  openingCash: number,
  rows: readonly CashRow[],
  firstDay: string,
  lastDay: string,
  today: string,
): PeriodCash {
  const opening = openingCash + cashFlow(rows.filter((r) => r.trx_date < firstDay));
  if (today < firstDay) return { opening, closing: opening, closingIsToday: false };
  const running = today <= lastDay;
  const until = running ? today : lastDay;
  return { opening, closing: cashBalance(openingCash, rows, until), closingIsToday: running };
}
