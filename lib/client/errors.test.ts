import { describe, expect, it } from "vitest";
import { T } from "@/lib/text";
import { mapDbError, mapLoginError } from "./errors";

describe("pemetaan galat database", () => {
  it("kode trigger TERA_ menjadi pesan sederhana", () => {
    expect(mapDbError({ message: "TERA_PERIOD_SEALED: periode 2026-01 sudah disegel dan terkunci" })).toBe(T.errors.periodSealed);
    expect(mapDbError({ message: "TERA_PERIOD_PENDING: periode 2026-01 sedang menunggu" })).toBe(T.errors.periodPending);
    expect(mapDbError({ message: "TERA_SAMPLE_FORBIDDEN: data contoh" })).toBe(T.errors.sampleForbidden);
    expect(mapDbError({ message: "TERA_SOURCE_LOCKED: x" })).toBe(T.errors.sourceLocked);
    expect(mapDbError({ message: "TERA_BAD_CORRECTION: x" })).toBe(T.errors.badCorrection);
    expect(mapDbError({ message: "TERA_IMMUTABLE: x" })).toBe(T.errors.immutable);
  });

  it("RLS, cek nilai, dan jaringan", () => {
    expect(mapDbError({ code: "42501", message: 'new row violates row-level security policy for table "transactions"' })).toBe(T.errors.permission);
    expect(mapDbError({ code: "23514", message: "violates check constraint" })).toBe(T.errors.invalidValue);
    expect(
      mapDbError({ code: "23514", message: 'new row for relation "transactions" violates check constraint "transactions_category_type_check"' }),
    ).toBe(T.errors.categoryRequired);
    expect(mapDbError({ code: "23514", message: 'violates check constraint "transactions_category_check"' })).toBe(T.errors.categoryRequired);
    expect(mapDbError(new TypeError("Failed to fetch"))).toBe(T.errors.network);
    expect(mapDbError({ message: "something else" })).toBe(T.errors.unknown);
    expect(mapDbError(null)).toBe(T.errors.unknown);
  });

  it("pesan tidak pernah memuat teks galat mentah", () => {
    const raw = "TERA_PERIOD_SEALED: periode 2026-01 sudah disegel";
    expect(mapDbError({ message: raw })).not.toContain("TERA_");
  });
});

describe("pemetaan galat login", () => {
  it("email tidak terdaftar, sandi salah, dan email belum dikonfirmasi: pesan yang sama", () => {
    const a = mapLoginError({ status: 400, message: "Invalid login credentials" });
    const b = mapLoginError({ status: 400, message: "Email not confirmed" });
    const c = mapLoginError({ status: 422, message: "User not found" });
    expect(a).toBe(T.login.failed);
    expect(b).toBe(a);
    expect(c).toBe(a);
  });

  it("batas percobaan dan jaringan dibedakan", () => {
    expect(mapLoginError({ status: 429, message: "Request rate limit reached" })).toBe(T.login.rateLimited);
    expect(mapLoginError({ name: "AuthRetryableFetchError", message: "Failed to fetch" })).toBe(T.login.network);
  });
});

describe("pemetaan galat daftar", () => {
  it("email sudah terdaftar dan galat lain: satu pesan umum", async () => {
    const { mapSignUpError } = await import("./errors");
    const exists = mapSignUpError({ status: 422, code: "user_already_exists", message: "User already registered" } as never);
    const invalid = mapSignUpError({ status: 400, message: "Unable to validate email address: invalid format" });
    expect(exists).toBe(T.signup.failed);
    expect(invalid).toBe(exists);
  });
  it("sandi lemah dan batas percobaan dibedakan", async () => {
    const { mapSignUpError } = await import("./errors");
    expect(mapSignUpError({ status: 422, code: "weak_password", message: "Password should be at least 8 characters." } as never)).toBe(T.signup.weakPassword);
    expect(mapSignUpError({ status: 429, message: "email rate limit exceeded" })).toBe(T.signup.rateLimited);
  });
});
