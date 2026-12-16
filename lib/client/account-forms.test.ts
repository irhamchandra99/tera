import { describe, expect, it } from "vitest";
import { T } from "@/lib/text";
import { passwordProblem, validateBusiness, validateSignup } from "./account-forms";

describe("form daftar", () => {
  it("validasi email, panjang sandi, dan konfirmasi", () => {
    expect(validateSignup({ email: "", password: "", passwordConfirm: "" })).toBe(T.signup.emptyFields);
    expect(validateSignup({ email: "bukan-email", password: "rahasia123", passwordConfirm: "rahasia123" })).toBe(T.signup.invalidEmail);
    expect(validateSignup({ email: "a@b.co", password: "pendek", passwordConfirm: "pendek" })).toBe(passwordProblem("pendek"));
    expect(validateSignup({ email: "a@b.co", password: "Uji4567!!", passwordConfirm: "Uji4567!?" })).toBe(T.signup.passwordMismatch);
    expect(validateSignup({ email: "a@b.co", password: "Uji4567!!", passwordConfirm: "Uji4567!!" })).toBeNull();
  });

  it.each([
    ["Uji4567!!", []],
    ["uji4567!!", ["uppercase"]],
    ["TeraTera!!", ["digit"]],
    ["Uji456789", ["symbol"]],
    ["Tera1!", ["length"]],
    ["", ["length", "uppercase", "digit", "symbol"]],
  ] as const)("aturan kata sandi: %j", (password, missing) => {
    const expected = missing.length ? T.signup.passwordMissing(missing.map((m) => T.signup.passwordRules[m])) : null;
    expect(passwordProblem(password)).toBe(expected);
    if (password) expect(passwordProblem(password) ?? "").not.toContain(password);
  });
});

describe("form usaha", () => {
  it("nama dinormalkan, saldo awal rupiah bulat, kosong = 0", () => {
    expect(validateBusiness({ name: "  Warung   Senja ", openingCash: "1.500.000" })).toEqual({ ok: true, data: { name: "Warung Senja", openingCash: 1_500_000 } });
    expect(validateBusiness({ name: "Warung", openingCash: "" })).toEqual({ ok: true, data: { name: "Warung", openingCash: 0 } });
  });
  it("nama kosong atau saldo tidak valid ditolak", () => {
    expect(validateBusiness({ name: "  ", openingCash: "1,5" })).toEqual({
      ok: false,
      errors: { name: T.onboarding.nameRequired, openingCash: T.onboarding.openingCashInvalid },
    });
    expect(validateBusiness({ name: "x".repeat(101), openingCash: "0" })).toMatchObject({ ok: false, errors: { name: T.onboarding.nameTooLong } });
  });
});
