/**
 * SHA-256 for Tera (SPEC 3.0, 3.4, 3.5).
 *
 * Uses the Web Crypto API (`globalThis.crypto.subtle`), which exists in Node.js >= 19,
 * in modern browsers and in edge runtimes. One implementation, no dependency, and the
 * same code path for server data hashes and the browser-side PDF check (SPEC 6.2).
 */

const HEX64 = /^[0-9a-f]{64}$/;

function subtle(): SubtleCrypto {
  const c = globalThis.crypto;
  if (!c?.subtle) {
    throw new Error("Web Crypto (crypto.subtle) tidak tersedia di lingkungan ini.");
  }
  return c.subtle;
}

function toHex(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let out = "";
  for (const b of bytes) out += b.toString(16).padStart(2, "0");
  return out;
}

/** SHA-256 of raw bytes, as 64 lowercase hex characters. */
export async function sha256Bytes(bytes: ArrayBuffer | Uint8Array): Promise<string> {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  // Copy into a fresh ArrayBuffer so the digest never sees bytes outside the view.
  const copy = new Uint8Array(view.byteLength);
  copy.set(view);
  return toHex(await subtle().digest("SHA-256", copy.buffer));
}

/** SHA-256 of the UTF-8 bytes of a string, as 64 lowercase hex characters (SPEC 3.0). */
export async function sha256Hex(text: string): Promise<string> {
  if (!text.isWellFormed()) {
    throw new Error("Teks bukan Unicode yang valid (ada surrogate tunggal).");
  }
  return sha256Bytes(new TextEncoder().encode(text));
}

/** fileHash = SHA-256 of the stored PDF bytes (SPEC 3.4). */
export async function fileHash(bytes: ArrayBuffer | Uint8Array): Promise<string> {
  return sha256Bytes(bytes);
}

/** Converts a 64-char lowercase hex hash to the `bytes32` form sent on chain: `0x` + hex (SPEC 3.5). */
export function toBytes32(hash: string): `0x${string}` {
  if (!HEX64.test(hash)) {
    throw new Error("Hash harus 64 karakter heksadesimal huruf kecil.");
  }
  return `0x${hash}`;
}

/** Returns true if `value` is a 64-char lowercase hex hash. */
export function isHash(value: unknown): value is string {
  return typeof value === "string" && HEX64.test(value);
}
