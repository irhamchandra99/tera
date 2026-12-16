/** Tes render komponen gerak (server-side render, tanpa DOM). */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { HeroBackground, heroColumns } from "./HeroBackground";
import { PauseWhenHidden } from "./PauseWhenHidden";
import { RevealRoot } from "./Reveal";
import { reveal } from "./reveal-props";

describe("HeroBackground", () => {
  it("menghitung 28 kolom yang selalu sama (deterministik)", () => {
    const a = heroColumns();
    expect(a).toHaveLength(28);
    expect(heroColumns()).toEqual(a);
    // Kolom tepi paling redup, kolom tengah paling terang (sebelum jitter).
    expect(a[0]?.background).toContain("rgba(34,197,94,0.045)");
    expect(a[0]?.delay).toBe("-0.00s");
    expect(a[10]?.delay).toBe("-0.30s"); // (10 * 0.73) % 7
  });

  it("semua lapisan aria-hidden; notch hanya muncul bila diminta", () => {
    const plain = renderToStaticMarkup(createElement(HeroBackground));
    expect(plain).toMatch(/^<div class="hero-bg" aria-hidden="true">/);
    expect(plain.match(/class="col"/g)).toHaveLength(28);
    expect(plain).toContain('class="sweep"');
    expect(plain).toContain('class="glow"');
    expect(plain).not.toContain("notch");

    const withNotch = renderToStaticMarkup(createElement(HeroBackground, { notch: true }));
    expect(withNotch).toContain('class="notch-edge"');
    expect(withNotch).toContain('class="notch"');
  });
});

describe("Reveal", () => {
  it("helper reveal mengisi data-reveal dan --i (dibatasi 0..6)", () => {
    expect(reveal()).toEqual({ "data-reveal": "up", style: { "--i": 0 } });
    expect(reveal("scale", 3)).toEqual({ "data-reveal": "scale", style: { "--i": 3 } });
    expect(reveal("left", 12).style).toEqual({ "--i": 6 });
    expect(reveal("fade", -2).style).toEqual({ "--i": 0 });
  });

  it("tanpa JavaScript konten tetap terlihat (tidak ada reveal-ready di HTML server)", () => {
    const html = renderToStaticMarkup(createElement(RevealRoot, { className: "landing" }, createElement("h2", reveal("up", 0), "Judul")));
    expect(html).toBe('<div class="landing"><h2 data-reveal="up" style="--i:0">Judul</h2></div>');
  });
});

describe("PauseWhenHidden", () => {
  it("hanya merender penanda tersembunyi", () => {
    expect(renderToStaticMarkup(createElement(PauseWhenHidden))).toBe('<span hidden=""></span>');
  });
});
