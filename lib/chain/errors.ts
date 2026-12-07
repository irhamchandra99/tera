/**
 * Chain errors for sealing. Every error leaving lib/chain is one of these classes, built
 * from our own text plus a redacted short detail. The original viem error is never attached
 * as `cause`, because viem messages can contain the RPC URL (which may carry an API key).
 */

export type ChainErrorKind =
  /** Node chain id is not the allowed one. Nothing was sent. */
  | "wrong-chain"
  /** Gas estimation reverted (for example AlreadySealed). Nothing was sent (SPEC 3.5). */
  | "estimate-reverted"
  /** Transaction was not sent: RPC failure, nonce conflict after one retry, or estimate failure. */
  | "not-sent"
  /** Reading from the chain failed. */
  | "read-failed"
  /** Input refused before any RPC call (bad docId, bad hash). */
  | "invalid-input";

export class ChainError extends Error {
  readonly kind: ChainErrorKind;
  /** Decoded custom error name for `estimate-reverted`, e.g. "AlreadySealed". */
  readonly revertName: string | null;
  /** Redacted technical detail for server logs. */
  readonly detail: string;

  constructor(kind: ChainErrorKind, message: string, detail = "", revertName: string | null = null) {
    super(message);
    this.name = "ChainError";
    this.kind = kind;
    this.detail = detail;
    this.revertName = revertName;
  }
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Removes every secret (case-insensitive) from a text. */
export function redact(text: string, secrets: readonly string[]): string {
  let out = text;
  for (const secret of secrets) {
    if (secret.length < 8) continue;
    out = out.replace(new RegExp(escapeRegExp(secret), "gi"), "<redacted>");
  }
  return out;
}

/** Short, redacted description of any thrown value. Stack traces are not included. */
export function describeError(error: unknown, secrets: readonly string[]): string {
  let text: string;
  if (error && typeof error === "object") {
    const e = error as { shortMessage?: unknown; message?: unknown; name?: unknown; details?: unknown };
    const short = typeof e.shortMessage === "string" ? e.shortMessage : null;
    const message = typeof e.message === "string" ? e.message : String(error);
    const name = typeof e.name === "string" ? e.name : "Error";
    // viem keeps the node's own message in `details`.
    const details = typeof e.details === "string" && e.details !== short ? ` (${e.details})` : "";
    text = `${name}: ${short ?? message.split("\n")[0]}${details}`;
  } else {
    text = String(error);
  }
  return redact(text, secrets).slice(0, 500);
}
