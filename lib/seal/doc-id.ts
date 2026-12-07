/**
 * Report document id (SPEC 1): `TERA-` + 8 random characters from A-Z and 0-9.
 * Characters come from crypto.randomInt, which uses rejection sampling, so every
 * character is uniform. Math.random is never used.
 */
import { randomInt } from "node:crypto";

export const DOC_ID_REGEX = /^TERA-[A-Z0-9]{8}$/;
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

export type RandomIntFn = (max: number) => number;

/** Generates a new docId. `rand(max)` must return a uniform integer in [0, max). */
export function generateDocId(rand: RandomIntFn = randomInt): string {
  let out = "TERA-";
  for (let i = 0; i < 8; i++) {
    const n = rand(ALPHABET.length);
    if (!Number.isInteger(n) || n < 0 || n >= ALPHABET.length) {
      throw new Error("Sumber acak docId mengembalikan nilai di luar rentang.");
    }
    out += ALPHABET[n];
  }
  return out;
}

/** True only for an exact match: no trimming, no case change (SPEC 6.1). */
export function isValidDocId(value: unknown): value is string {
  return typeof value === "string" && DOC_ID_REGEX.test(value);
}

export class InvalidDocIdError extends Error {
  constructor() {
    super("docId tidak valid (harus TERA- diikuti 8 huruf besar atau angka).");
    this.name = "InvalidDocIdError";
  }
}

export function assertDocId(value: unknown): asserts value is string {
  if (!isValidDocId(value)) throw new InvalidDocIdError();
}
