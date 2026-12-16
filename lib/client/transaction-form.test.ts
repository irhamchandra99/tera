import { describe, expect, it } from "vitest";
import { T } from "@/lib/text";
import { emptyForm, formFromRow, validateTransaction, type TransactionFormValues } from "./transaction-form";

const TODAY = "2026-12-07";
const base: TransactionFormValues = { ...emptyForm(TODAY), item: "Es teh", quantity: "1", amount: "60.000" };

describe("validasi form transaksi", () => {
  it("draf bersih: teks dinormalkan, nominal bulat, tanpa created_at dan source", () => {
    const r = validateTransaction({ ...base, item: "  Es   teh ", note: "   ", quantity: "12", channel: "qris" }, TODAY);
    expect(r).toEqual({
      ok: true,
      draft: { trx_date: TODAY, type: "in", channel: "qris", category: null, item: "Es teh", quantity: 12, amount: 60000, note: null },
    });
    if (r.ok) {
      expect(r.draft).not.toHaveProperty("created_at");
      expect(r.draft).not.toHaveProperty("source");
    }
  });

  it("tanggal masa depan dan tanggal tidak nyata ditolak (BR-05)", () => {
    expect(validateTransaction({ ...base, trx_date: "2026-12-08" }, TODAY)).toEqual({ ok: false, errors: { trx_date: T.validation.dateFuture } });
    expect(validateTransaction({ ...base, trx_date: "2026-02-30" }, TODAY)).toMatchObject({ ok: false, errors: { trx_date: T.validation.dateRequired } });
  });

  it("jenis dan saluran hanya dari daftar", () => {
    expect(validateTransaction({ ...base, type: "hutang" }, TODAY)).toMatchObject({ ok: false, errors: { type: T.validation.typeInvalid } });
    expect(validateTransaction({ ...base, channel: "kartu" }, TODAY)).toMatchObject({ ok: false, errors: { channel: T.validation.channelInvalid } });
  });

  it("nominal, jumlah, dan keterangan", () => {
    expect(validateTransaction({ ...base, amount: "1.5" }, TODAY)).toMatchObject({ ok: false, errors: { amount: T.validation.amountInvalid } });
    expect(validateTransaction({ ...base, item: "   " }, TODAY)).toMatchObject({ ok: false, errors: { item: T.validation.itemRequired } });
    expect(validateTransaction({ ...base, type: "prive", amount: "0" }, TODAY)).toMatchObject({ ok: true, draft: { type: "prive", amount: 0 } });
  });

  it("jumlah wajib untuk semua jenis: bilangan bulat 1 sampai 999.999.999", () => {
    for (const type of ["in", "out", "prive"]) {
      const values = { ...base, type, category: "hpp" };
      for (const quantity of ["", "   "]) {
        expect(validateTransaction({ ...values, quantity }, TODAY)).toEqual({ ok: false, errors: { quantity: T.validation.quantityRequired } });
      }
      for (const quantity of ["0", "-1", "1,5", "dua", "1000000000"]) {
        expect(validateTransaction({ ...values, quantity }, TODAY)).toEqual({ ok: false, errors: { quantity: T.validation.quantityInvalid } });
      }
      expect(validateTransaction({ ...values, quantity: "999999999" }, TODAY)).toMatchObject({ ok: true, draft: { type, quantity: 999_999_999 } });
    }
  });

  it("form kosong: setiap isian wajib punya galat, catatan tidak", () => {
    const empty = { trx_date: "", type: "", channel: "", category: "", item: "", quantity: "", amount: "", note: "" };
    const r = validateTransaction(empty, TODAY);
    expect(r.ok ? [] : Object.keys(r.errors).sort()).toEqual(["amount", "channel", "item", "quantity", "trx_date", "type"]);
  });

  it("semua terisi lolos; catatan kosong menjadi null", () => {
    const full = { ...base, type: "out", category: "hpp", quantity: "3", note: "untuk stok" };
    expect(validateTransaction(full, TODAY)).toEqual({
      ok: true,
      draft: { trx_date: TODAY, type: "out", channel: "cash", category: "hpp", item: "Es teh", quantity: 3, amount: 60000, note: "untuk stok" },
    });
    expect(validateTransaction({ ...full, note: "" }, TODAY)).toMatchObject({ ok: true, draft: { note: null } });
  });

  it("formFromRow mengisi form untuk diubah", () => {
    expect(
      formFromRow({ trx_date: "2026-11-02", type: "out", channel: "transfer", category: "hpp", item: "Gula", quantity: null, amount: 45000, note: null }),
    ).toEqual({ trx_date: "2026-11-02", type: "out", channel: "transfer", category: "hpp", item: "Gula", quantity: "", amount: "45000", note: "" });
    // Pengeluaran lama tanpa kategori dan jumlah: form kosong, pengguna wajib mengisi saat menyimpan.
    const old = formFromRow({ trx_date: "2026-11-02", type: "out", channel: "cash", category: null, item: "Plastik", quantity: null, amount: 5000, note: null });
    expect(old.category).toBe("");
    expect(old.quantity).toBe("");
    expect(validateTransaction(old, TODAY)).toEqual({
      ok: false,
      errors: { category: T.validation.categoryRequired, quantity: T.validation.quantityRequired },
    });
    expect(validateTransaction({ ...old, category: "hpp", quantity: "4" }, TODAY)).toMatchObject({ ok: true, draft: { category: "hpp", quantity: 4 } });
  });

  it("kategori wajib untuk pengeluaran (SPEC 3.0 versi 4.0)", () => {
    for (const category of ["hpp", "biaya_tetap", "biaya_lain"]) {
      expect(validateTransaction({ ...base, type: "out", category }, TODAY)).toMatchObject({ ok: true, draft: { type: "out", category } });
    }
    expect(validateTransaction({ ...base, type: "out", category: "" }, TODAY)).toEqual({ ok: false, errors: { category: T.validation.categoryRequired } });
    expect(validateTransaction({ ...base, type: "out", category: "bahan" }, TODAY)).toEqual({ ok: false, errors: { category: T.validation.categoryRequired } });
    // Galat kategori muncul bersama galat lain.
    expect(validateTransaction({ ...base, type: "out", category: "", amount: "x" }, TODAY)).toMatchObject({
      ok: false,
      errors: { category: T.validation.categoryRequired, amount: T.validation.amountInvalid },
    });
  });

  it("pemasukan dan prive selalu mengirim kategori null, walau form masih menyimpan pilihan lama", () => {
    expect(validateTransaction({ ...base, type: "in", category: "hpp" }, TODAY)).toMatchObject({ ok: true, draft: { type: "in", category: null } });
    expect(validateTransaction({ ...base, type: "prive", category: "biaya_lain" }, TODAY)).toMatchObject({ ok: true, draft: { type: "prive", category: null } });
  });
});
