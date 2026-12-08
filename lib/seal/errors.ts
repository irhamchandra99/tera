/**
 * Seal errors with a stable code, an HTTP status, and a friendly Indonesian message (SPEC 7).
 * Messages never contain internal details; those go to the server log, redacted.
 */

export type SealErrorCode =
  | "UNAUTHORIZED"
  | "BUSINESS_NOT_FOUND"
  | "INVALID_INPUT"
  | "INVALID_PERIOD"
  | "INVALID_DOC_ID"
  | "PERIOD_NOT_ENDED"
  | "NO_TRANSACTIONS"
  | "SEAL_UNCATEGORIZED"
  | "ALREADY_SEALED"
  | "RESEND_NOT_ALLOWED"
  | "SEAL_CONFLICT"
  | "SEAL_FAILED"
  | "SEAL_DATA_CHANGED"
  | "STORAGE_FAILED"
  | "ANNUAL_NOT_READY"
  | "ANNUAL_DATA_MISMATCH"
  | "CONFIG_ERROR"
  | "INTERNAL";

const STATUS: Record<SealErrorCode, number> = {
  UNAUTHORIZED: 401,
  BUSINESS_NOT_FOUND: 404,
  INVALID_INPUT: 400,
  INVALID_PERIOD: 400,
  INVALID_DOC_ID: 400,
  PERIOD_NOT_ENDED: 422,
  NO_TRANSACTIONS: 422,
  SEAL_UNCATEGORIZED: 422,
  ALREADY_SEALED: 409,
  RESEND_NOT_ALLOWED: 409,
  SEAL_CONFLICT: 409,
  SEAL_FAILED: 502,
  SEAL_DATA_CHANGED: 409,
  STORAGE_FAILED: 503,
  ANNUAL_NOT_READY: 422,
  ANNUAL_DATA_MISMATCH: 409,
  CONFIG_ERROR: 503,
  INTERNAL: 500,
};

export class SealError extends Error {
  readonly code: SealErrorCode;
  readonly status: number;
  constructor(code: SealErrorCode, message: string) {
    super(message);
    this.name = "SealError";
    this.code = code;
    this.status = STATUS[code];
  }
}

export const MESSAGES = {
  sendFailed:
    "Segel gagal dikirim ke jaringan blockchain. Periode tidak dikunci; silakan coba lagi beberapa saat lagi.",
  conflict:
    "Segel ditolak karena ID dokumen sudah tercatat dengan isi berbeda. Periode tidak dikunci; silakan segel ulang.",
  pending: "Segel sedang menunggu konfirmasi jaringan. Buka lagi halaman ini beberapa saat lagi.",
  resendable:
    'Transaksi segel tidak ditemukan di jaringan. Pilih "Batalkan dan kirim ulang" untuk mengirim ulang dengan dokumen yang sama.',
  config: "Layanan segel belum siap. Hubungi pengelola Tera.",
  storage: "PDF laporan gagal disimpan. Periode tidak dikunci; silakan coba lagi.",
} as const;
