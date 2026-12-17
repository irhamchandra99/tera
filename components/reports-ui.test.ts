/** Tes render halaman Laporan (Fase 5.3): data-testid tetap, status dan aksi sesuai keadaan. */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ReportItem } from "@/lib/client/data";
import { T } from "@/lib/text";
import { ReportTable, type ReportTableProps } from "./ReportTable";
import { SealPanel, type SealPanelProps } from "./SealPanel";

const noop = () => {};
const has = (html: string, id: string) => html.includes(`data-testid="${id}"`);
const TX = `0x${"a1".repeat(32)}`;

const report = (over: Partial<ReportItem> = {}): ReportItem => ({
  id: "r1",
  docId: "TERA-7XK2M9QD",
  kind: "monthly",
  period: "2026-11",
  status: "sealed",
  txHash: TX,
  sealedAt: "2026-12-11T10:58:00Z",
  submittedAt: "2026-12-11T10:57:00Z",
  coveredUntil: null,
  ...over,
});

const table = (reports: ReportItem[], over: Partial<ReportTableProps> = {}) =>
  renderToStaticMarkup(
    createElement(ReportTable, {
      reports,
      busyPeriod: null,
      resendable: [],
      onCheck: noop,
      onResend: noop,
      dataChecks: {},
      checkingData: null,
      onCheckData: noop,
      downloading: null,
      downloadErrors: {},
      onDownload: noop,
      ...over,
    }),
  );

const panel = (over: Partial<SealPanelProps> = {}) =>
  renderToStaticMarkup(createElement(SealPanel, { monthLabel: "November 2026", busy: false, result: null, onSeal: noop, ...over }));

describe("ReportTable", () => {
  it("tersegel: badge, tautan verifikasi dan Etherscan, waktu WIB, unduh dan periksa data", () => {
    const html = table([report()]);
    expect(html).toContain('data-testid="report-row" data-status="sealed" data-doc-id="TERA-7XK2M9QD"');
    expect(html).toContain("status-badge status-sealed");
    expect(html).toContain('data-testid="report-status">Tersegel<');
    expect(html).toMatch(/<a [^>]*href="\/v\/TERA-7XK2M9QD" target="_blank" rel="noopener" data-testid="report-verify-link">Buka verifikasi</);
    expect(html.indexOf("report-verify-link")).toBeLessThan(html.indexOf("report-download"));
    expect(html).toContain('<code data-testid="report-doc-id">TERA-7XK2M9QD</code>');
    expect(html).toContain('aria-label="Salin ID dokumen"');
    expect(html).toMatch(new RegExp(`title="${TX}"[^>]*data-testid="report-etherscan">Lihat di blockchain<`));
    expect(html).toContain(`https://sepolia.etherscan.io/tx/${TX}`);
    expect(html).toContain("Disegel 11/12/2026, 17.58");
    for (const id of ["report-doc-id", "report-etherscan", "report-download", "report-check-data"]) expect(has(html, id), id).toBe(true);
    expect(has(html, "report-check")).toBe(false);
  });

  it("tanpa docId: tombol verifikasi dan ID dokumen tidak tampil", () => {
    const html = table([report({ docId: "" })]);
    expect(has(html, "report-verify-link")).toBe(false);
    expect(has(html, "report-doc-id")).toBe(false);
  });

  it("menunggu: badge kuning, periksa status; kirim ulang hanya bila diizinkan", () => {
    const pending = report({ status: "pending", sealedAt: null });
    const html = table([pending]);
    expect(html).toContain("status-badge status-pending");
    expect(has(html, "report-check")).toBe(true);
    expect(has(html, "report-resend")).toBe(false);
    expect(has(html, "report-download")).toBe(false);
    expect(has(table([pending], { resendable: ["2026-11"] }), "report-resend")).toBe(true);
  });

  it("data berbeda: badge merah dan pesan; data cocok tetap Tersegel", () => {
    const bad = table([report()], { dataChecks: { "2026-11": { kind: "mismatch", message: T.reports.dataMismatch } } });
    expect(bad).toContain("status-badge status-mismatch");
    expect(bad).toContain(`data-testid="report-status">${T.reports.statusMismatch}<`);
    expect(bad).toContain('data-testid="report-data-result" data-result="mismatch"');
    const ok = table([report()], { dataChecks: { "2026-11": { kind: "match", message: T.reports.dataMatch } } });
    expect(ok).toContain("status-badge status-sealed");
  });

  it("tahunan tanpa periksa data; daftar kosong memberi petunjuk", () => {
    const annual = table([report({ kind: "annual", period: "2026" })]);
    expect(has(annual, "report-download")).toBe(true);
    expect(has(annual, "report-check-data")).toBe(false);
    const empty = table([]);
    expect(empty).toContain(`data-testid="report-empty">${T.reports.empty}<`);
    expect(empty).toContain(T.reports.emptyHint);
  });
});

describe("SealPanel", () => {
  const info = { docId: "TERA-7XK2M9QD", status: "sealed", txHash: TX, period: "2026-11" };

  it("biasa: tombol segel tanpa kalimat catatan", () => {
    const html = panel();
    expect(html).toContain(T.sealButton("November 2026"));
    expect(html).not.toContain("bukan kebenaran data awal");
    expect(has(html, "seal-busy")).toBe(false);
    expect(html).not.toContain('disabled=""');
  });

  it("menyegel: spinner dan tombol nonaktif", () => {
    const html = panel({ busy: true });
    expect(has(html, "seal-busy")).toBe(true);
    expect(html).toContain('class="spinner"');
    expect(html).toMatch(/<button[^>]*disabled=""/);
  });

  it("sudah tersegel: tombol nonaktif dengan data-testid yang sama", () => {
    const html = panel({ sealed: true });
    expect(html).toMatch(/<button[^>]*is-sealed[^>]*disabled="" aria-disabled="true" data-testid="seal-button">November 2026 tersegel</);
  });

  it("hasil: sukses dengan tautan, menunggu, dan galat", () => {
    const ok = panel({ sealed: true, result: { kind: "sealed", report: info, message: T.reports.sealedOk } });
    expect(ok).toContain("Laporan berhasil disegel. (TERA-7XK2M9QD)");
    expect(has(ok, "seal-etherscan")).toBe(true);
    expect(ok).toContain("November 2026 tersegel");
    const wait = panel({ result: { kind: "pending", report: { ...info, txHash: null }, canResend: false, message: "Menunggu." } });
    expect(wait).toContain("seal-note-pending");
    expect(has(wait, "seal-etherscan")).toBe(false);
    const err = panel({ result: { kind: "error", code: "X", status: 500, message: "Gagal." } });
    expect(err).toContain('role="alert" data-testid="seal-error">Gagal.<');
  });
});
