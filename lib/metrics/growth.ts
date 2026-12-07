/**
 * Month-over-month growth (SPEC 16.4). Integer arithmetic only; percent rounded half away from
 * zero to one decimal: persenX10 = sign(selisih) * floor((2a + b) / (2b)), a = |selisih| * 1000,
 * b = |prev|.
 */

export type Growth =
  | { kind: "none" }
  | { kind: "value"; diff: number; percentX10: number; label: string };

/** "+16,7%", "-3,0%", "+0,0%" */
export function formatPercentX10(percentX10: number): string {
  const sign = percentX10 < 0 ? "-" : "+";
  const abs = Math.abs(percentX10);
  return `${sign}${Math.floor(abs / 10)},${abs % 10}%`;
}

/**
 * @param current value of the metric for month B
 * @param prev value for month B-1
 * @param prevHasTransactions whether the business had any confirmed transaction in B-1
 */
export function growth(current: number, prev: number, prevHasTransactions: boolean): Growth {
  if (!prevHasTransactions || prev === 0) return { kind: "none" };
  const diff = current - prev;
  const a = BigInt(Math.abs(diff)) * 1000n;
  const b = BigInt(Math.abs(prev));
  const magnitude = (2n * a + b) / (2n * b);
  const percentX10 = Number(diff < 0 ? -magnitude : magnitude);
  return { kind: "value", diff, percentX10, label: formatPercentX10(percentX10) };
}
