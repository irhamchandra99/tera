/** Tes render tampilan halaman Transaksi (Fase 5.1): data-testid tetap, aturan tampil tidak berubah. */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { TransactionItem } from "@/lib/client/data";
import { buildMonthSummary } from "@/lib/client/summary";
import { emptyForm } from "@/lib/client/transaction-form";
import { T } from "@/lib/text";
import { MonthPicker } from "./MonthPicker";
import { MonthSummary } from "./MonthSummary";
import { TransactionForm } from "./TransactionForm";
import { TransactionTable } from "./TransactionTable";

const noop = () => {};
const has = (html: string, id: string) => html.includes(`data-testid="${id}"`);

function form(type: string, mode: "new" | "edit" = "new") {
  return renderToStaticMarkup(
    createElement(TransactionForm, {
      mode,
      values: { ...emptyForm("2026-12-08"), type },
      errors: { amount: "Nominal salah" },
      saving: false,
      maxDate: "2026-12-08",
      onChange: noop,
      onSubmit: noop,
      onCancel: noop,
    }),
  );
}

describe("TransactionForm", () => {
  it("jenis tetap tiga radio asli di dalam segmented control", () => {
    const html = form("in");
    expect(html).toContain('class="segmented"');
    for (const t of ["in", "out", "prive"]) expect(html).toMatch(new RegExp(`type="radio"[^>]*data-testid="input-type-${t}"`));
    expect(html).toContain(T.form.typeHints.in);
  });

  it("kategori hanya tampil untuk Pengeluaran", () => {
    expect(has(form("in"), "input-category")).toBe(false);
    expect(has(form("prive"), "input-category")).toBe(false);
    const out = form("out");
    expect(has(out, "input-category")).toBe(true);
    expect(out).toContain(T.form.categoryHelp);
  });

  it("isian wajib bertanda *, catatan opsional, tanpa required bawaan browser", () => {
    const html = form("out");
    for (const label of [T.form.date, T.form.type, T.form.category, T.form.channel, T.form.item, T.form.quantity, T.form.amount]) {
      expect(label).toMatch(/ \*$/);
      expect(html).toContain(label);
    }
    expect(html).toContain("Catatan (opsional)");
    expect(html).toContain(`<option value="" selected="">${T.form.categoryPlaceholder}</option>`);
    expect(html).toMatch(/<form[^>]* noValidate=""/i);
  });

  it("semua field, galat, dan tombol tetap ada; Batal hanya saat mengubah", () => {
    const html = form("in");
    for (const id of ["transaction-form", "input-date", "input-channel", "input-item", "input-quantity", "input-amount", "input-note", "transaction-submit", "error-amount"]) {
      expect(has(html, id), id).toBe(true);
    }
    expect(has(html, "transaction-cancel")).toBe(false);
    expect(has(form("in", "edit"), "transaction-cancel")).toBe(true);
  });
});

const row = (over: Partial<TransactionItem>): TransactionItem => ({
  id: "t1",
  trx_date: "2026-12-08",
  type: "in",
  channel: "qris",
  category: null,
  item: "Kopi",
  quantity: 2,
  amount: 44000,
  note: null,
  source: "manual",
  status: "confirmed",
  created_at: "2026-12-08T03:00:00Z",
  ...over,
});

describe("TransactionTable", () => {
  const rows = [
    row({}),
    row({ id: "t2", type: "out", category: null, source: "sample", quantity: null }),
    row({ id: "t3", trx_date: "2026-12-07", type: "out", category: "hpp" }),
    row({ id: "t4", trx_date: "2026-12-07", type: "prive", quantity: null }),
  ];

  it("dikelompokkan per tanggal sesuai urutan props, dengan nama hari", () => {
    const html = renderToStaticMarkup(createElement(TransactionTable, { rows, lock: "open", onEdit: noop, onDelete: noop }));
    expect(html.match(/class="trx-group"/g)).toHaveLength(2);
    expect(html).toContain("Selasa, 8 Des 2026");
    expect(html).toContain("Senin, 7 Des 2026");
    // Urutan baris tidak berubah.
    expect([...html.matchAll(/data-testid="transaction-row" data-id="(t\d)"/g)].map((m) => m[1])).toEqual(["t1", "t2", "t3", "t4"]);
  });

  it("baris: li dengan data-id/data-type, kategori selalu ada, nominal tanpa tanda di teks", () => {
    const html = renderToStaticMarkup(createElement(TransactionTable, { rows, lock: "open", onEdit: noop, onDelete: noop }));
    expect(html).toContain('<li class="trx-item trx-in" data-testid="transaction-row" data-id="t1" data-type="in">');
    expect(html.match(/data-testid="transaction-category"/g)).toHaveLength(4);
    expect(html).toContain('data-testid="transaction-category" data-category=""></span>');
    expect(html).toContain('data-testid="transaction-category" data-category="hpp">HPP</span>');
    expect(html).toContain('data-testid="transaction-amount">Rp44.000</p>');
    expect(html).toContain(T.list.quantityLabel(2));
  });

  it("bulan terbuka: tombol ikon Ubah/Hapus berlabel, kategori belum dikategorikan", () => {
    const html = renderToStaticMarkup(createElement(TransactionTable, { rows, lock: "open", onEdit: noop, onDelete: noop }));
    expect(html.match(/data-testid="transaction-row"/g)).toHaveLength(4);
    expect(html.match(/data-testid="transaction-edit"/g)).toHaveLength(4);
    expect(html.match(/data-testid="transaction-delete"/g)).toHaveLength(4);
    expect(html.match(new RegExp(`aria-label="${T.list.editAria}"`, "g"))).toHaveLength(4);
    expect(html.match(new RegExp(`aria-label="${T.list.deleteAria}"`, "g"))).toHaveLength(4);
    expect(has(html, "transaction-locked")).toBe(false);
    expect(html).toContain(T.list.uncategorized);
    expect(html).toContain(T.common.sampleData);
    expect(html).toContain(T.countLabel(4));
    // Wadah gulir bisa difokus keyboard dan punya nama untuk pembaca layar.
    expect(html).toContain(`class="trx-scroll" tabindex="0" role="region" aria-label="${T.list.scrollLabel}"`);
    expect(html).toMatch(/<section class="transaction-list[^"]*" data-testid="transaction-list" data-lock="open">/);
  });

  it("bulan tersegel: tanpa tombol ubah/hapus, ada catatan kunci", () => {
    const html = renderToStaticMarkup(createElement(TransactionTable, { rows, lock: "sealed", onEdit: noop, onDelete: noop }));
    expect(has(html, "transaction-edit")).toBe(false);
    expect(has(html, "transaction-delete")).toBe(false);
    expect(html.match(/data-testid="transaction-locked"/g)).toHaveLength(4);
    expect(has(html, "lock-note")).toBe(true);
  });

  it("kosong: pesan kosong tetap memakai data-testid yang sama", () => {
    const html = renderToStaticMarkup(createElement(TransactionTable, { rows: [], lock: "open", onEdit: noop, onDelete: noop }));
    expect(html).toContain(`data-testid="transaction-empty">${T.list.empty}<`);
  });
});

describe("MonthPicker dan MonthSummary", () => {
  it("MonthPicker: tombol, label bulan, dan input bulan tetap ada", () => {
    const html = renderToStaticMarkup(createElement(MonthPicker, { period: "2026-12", label: "Desember 2026", onChange: noop, onPrevious: noop, onNext: noop }));
    for (const id of ["month-picker", "month-previous", "month-next", "month-label", "month-input"]) expect(has(html, id), id).toBe(true);
    expect(html).toContain('aria-label="Bulan sebelumnya"');
  });

  it("MonthSummary: semua angka dan label data contoh", () => {
    const summary = buildMonthSummary(
      [{ type: "in", amount: 50000, status: "confirmed", source: "sample" }],
      [{ type: "in", amount: 50000, status: "confirmed", trx_date: "2026-12-02" }],
      100000,
      "2026-12",
      "2026-12-08",
    );
    const html = renderToStaticMarkup(createElement(MonthSummary, { summary }));
    for (const id of ["month-summary", "sample-badge", "summary-in", "summary-out", "summary-prive", "summary-profit", "summary-cash-open", "summary-cash-close", "summary-count"]) {
      expect(has(html, id), id).toBe(true);
    }
    expect(html).toContain('class="summary-highlight"');
  });
});
