/** Tes render landing page (Fase 6): isi wajib SPEC 15.3, tujuan tautan, dan larangan klaim. */
import { createElement, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { T } from "@/lib/text";
import { CheckReport } from "./CheckReport";
import { Features } from "./Features";
import { FinalCta } from "./FinalCta";
import { Hero } from "./Hero";
import { HonestNote } from "./HonestNote";
import { HowItWorks } from "./HowItWorks";
import { VerifyExamples } from "./VerifyExamples";
import { verifyPath } from "./verify-path";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {} }) }));

const page = () =>
  renderToStaticMarkup(
    createElement(Fragment, null, ...[Hero, Features, HowItWorks, VerifyExamples, CheckReport, HonestNote, FinalCta].map((C, i) => createElement(C, { key: i }))),
  );

describe("landing page", () => {
  it("satu judul utama memakai kalimat dari SPEC, tanpa klaim yang dilarang", () => {
    const html = page();
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toContain("<h1>Catat mudah, segel laporan, buktikan ke bank</h1>");
    expect(html).toContain("Tera membuktikan laporan tidak berubah sejak disegel, bukan kebenaran data awal.");
    expect(html).not.toMatch(/dipercaya bank|mencegah manipulasi|anti-?korupsi|dijamin/i);
  });

  it("semua tautan di dalam halaman punya tujuan", () => {
    const html = page();
    const targets = [...html.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]);
    expect(targets.length).toBeGreaterThan(5);
    for (const id of targets) expect(html, id).toContain(`id="${id}"`);
    expect(html).toContain('href="/login"');
    expect(html).toContain('href="/signup"');
  });

  it("tiga kartu hero bisa difokus dan berlabel data contoh", () => {
    const html = page();
    for (const id of ["profit", "sealed", "verify"]) expect(html).toMatch(new RegExp(`<a href="#[^"]+"[^>]*data-testid="hero-card-${id}"`));
    const t = T.landing.cards;
    for (const text of [t.profitNote, t.sealedPill, t.verifyPill]) expect(text).toContain("data contoh");
  });

  it("notch hanya di hero; latar bergerak ada di hero dan ajakan daftar", () => {
    const html = page();
    expect(html.match(/class="notch"/g)).toHaveLength(1);
    expect(html.match(/class="hero-bg"/g)).toHaveLength(2);
  });

  it("gerak saat scroll: enam fitur, tiga langkah berurutan, contoh dari kiri dan kanan", () => {
    const html = page();
    expect(html.match(/data-reveal="scale"/g)).toHaveLength(6);
    const steps = [...html.matchAll(/class="step-card" data-reveal="up" style="--i:(\d)"/g)].map((m) => m[1]);
    expect(steps).toEqual(["0", "1", "2"]);
    expect(html).not.toContain("data-reveal=\"line\"");
    expect(html).toMatch(/data-testid="example-match" data-reveal="left"/);
    expect(html).toMatch(/data-testid="example-mismatch" data-reveal="right"/);
  });

  it("cek laporan mengarah ke /v/<docId>; kosong ditolak", () => {
    expect(verifyPath("TERA-QMZ6W6B6")).toBe("/v/TERA-QMZ6W6B6");
    expect(verifyPath("  tera-qmz6w6b6 ")).toBe("/v/TERA-QMZ6W6B6");
    expect(verifyPath("a/../b?x")).toBe("/v/A%2F..%2FB%3FX");
    expect(verifyPath("   ")).toBeNull();
  });

  it("cek laporan: awalnya tidak sibuk, label Memeriksa… sudah disiapkan agar lebar tombol tetap", () => {
    const html = renderToStaticMarkup(createElement(CheckReport));
    expect(html).toMatch(/<form[^>]*aria-busy="false"[^>]*data-testid="check-report-form"/);
    expect(html).toMatch(/<button type="submit" class="check-submit" aria-busy="false" data-testid="check-report-submit">/);
    expect(html).not.toMatch(/<(input|button)[^>]*disabled/);
    expect(html).toContain(`<span class="check-submit-busy" aria-hidden="true"><span class="spinner spinner-on-primary"></span>${T.landing.check.checking}</span>`);
    expect(html).toContain('<p class="sr-only" role="status" aria-live="polite"></p>');
  });
});
