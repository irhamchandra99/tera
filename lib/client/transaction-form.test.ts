import { describe, expect, it } from "vitest";
import { T } from "@/lib/text";
import { emptyForm, formFromRow, validateTransaction, type TransactionFormValues } from "./transaction-form";

const TODAY = "2026-12-07";
const base: TransactionFormValues = { ...emptyForm(TODAY), item: "Es teh", amount: "60.000" };

describe("validasi form transaksi", () => {
  it("draf bersih: teks dinormalkan, nominal bulat, tanpa created_at dan source", () => {
    const r = validateTransaction({ ...base, item: "  Es   teh ", note: "   ", quantity: "12", channel: "qris" }, TODAY);
    expect(r).toEqual({
      ok: true,
      draft: { trx_date: TODAY, type: "in", channel: "qris", item: "Es teh", quantity: 12, amount: 60000, note: null },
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
    expect(validateTransaction({ ...base, quantity: "0" }, TODAY)).toMatchObject({ ok: false, errors: { quantity: T.validation.quantityInvalid } });
    expect(validateTransaction({ ...base, item: "   " }, TODAY)).toMatchObject({ ok: false, errors: { item: T.validation.itemRequired } });
    expect(validateTransaction({ ...base, type: "prive", amount: "0" }, TODAY)).toMatchObject({ ok: true, draft: { type: "prive", amount: 0 } });
  });

  it("formFromRow mengisi form untuk diubah", () => {
    expect(
      formFromRow({ trx_date: "2026-11-02", type: "out", channel: "transfer", item: "Gula", quantity: null, amount: 45000, note: null }),
    ).toEqual({ trx_date: "2026-11-02", type: "out", channel: "transfer", item: "Gula", quantity: "", amount: "45000", note: "" });
  });
});
