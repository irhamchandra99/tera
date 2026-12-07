/**
 * PDF check in the browser (SPEC 6.2): the file's SHA-256 is computed locally with Web Crypto
 * (lib/hash), compared with the fileHash recorded on chain. The file never leaves the device.
 */
import { fileHash } from "@/lib/hash/sha256";

export const MAX_PDF_BYTES = 10 * 1024 * 1024;

export type PdfCheckResult =
  | { kind: "match"; computed: string }
  | { kind: "mismatch"; computed: string }
  | { kind: "invalid"; reason: "not-pdf" | "too-large" | "read-failed" | "no-expected" };

/** Compares PDF bytes with the expected on-chain fileHash (64 lowercase hex). */
export async function checkPdfBytes(bytes: Uint8Array | ArrayBuffer, expected: string | null): Promise<PdfCheckResult> {
  if (!expected || !/^[0-9a-f]{64}$/.test(expected)) return { kind: "invalid", reason: "no-expected" };
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (view.byteLength > MAX_PDF_BYTES) return { kind: "invalid", reason: "too-large" };
  // "%PDF-" header check only to catch a wrong file choice; the hash decides authenticity.
  const header = String.fromCharCode(...view.subarray(0, 5));
  if (header !== "%PDF-") return { kind: "invalid", reason: "not-pdf" };
  const computed = await fileHash(view);
  return computed === expected ? { kind: "match", computed } : { kind: "mismatch", computed };
}

/** Reads a File chosen by the user and checks it. */
export async function checkPdfFile(file: File, expected: string | null): Promise<PdfCheckResult> {
  if (file.size > MAX_PDF_BYTES) return { kind: "invalid", reason: "too-large" };
  let buffer: ArrayBuffer;
  try {
    buffer = await file.arrayBuffer();
  } catch {
    return { kind: "invalid", reason: "read-failed" };
  }
  return checkPdfBytes(buffer, expected);
}
