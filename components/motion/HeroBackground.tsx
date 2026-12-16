import type { CSSProperties } from "react";

/**
 * Latar hero gelap yang terus beranimasi (docs/DESIGN.md bagian 8.1).
 * Komponen server tanpa state. Induknya wajib `position: relative` (dan sebaiknya `overflow: hidden`);
 * isi hero diletakkan setelah komponen ini dengan `position: relative; z-index: 1`.
 * Semua lapisan dekoratif: `aria-hidden` dan `pointer-events: none` (lihat globals.css bagian gerak).
 */

const COLUMN_COUNT = 28;
const JITTER = [
  0.9, 1.15, 0.8, 1.05, 1.25, 0.85, 1.1, 0.95, 1.2, 0.8, 1.0, 1.3, 0.9, 1.15, 1.1, 0.85, 1.25, 0.95, 1.05, 0.8, 1.2, 0.9, 1.0,
  1.15, 0.85, 1.1, 0.95, 1.2,
];

export type HeroColumn = { background: string; delay: string };

/** Nilai kolom dihitung deterministik (tanpa Math.random) supaya hasil server dan browser selalu sama. */
export function heroColumns(): HeroColumn[] {
  const mid = (COLUMN_COUNT - 1) / 2;
  return Array.from({ length: COLUMN_COUNT }, (_, i) => {
    const t = 1 - Math.abs(i - mid) / mid;
    const a = (0.05 + 0.32 * Math.pow(t, 1.4)) * (JITTER[i] ?? 1);
    const b = Math.min(0.75, a * 1.9);
    const delay = (i * 0.73) % 7;
    return {
      background: `linear-gradient(180deg, rgba(34,197,94,0) 0%, rgba(34,197,94,${a.toFixed(3)}) 55%, rgba(61,220,132,${b.toFixed(3)}) 100%)`,
      delay: `-${delay.toFixed(2)}s`,
    };
  });
}

const COLUMNS = heroColumns();

type HeroBackgroundProps = {
  notch?: boolean;
  shade?: boolean;
  /** Kecepatan parallax lapisan kolom (lihat Parallax.tsx); kosong berarti diam. */
  parallax?: number;
};

export function HeroBackground({ notch = false, shade = false, parallax }: HeroBackgroundProps) {
  return (
    <div className="hero-bg" aria-hidden="true">
      <div className="cols" data-parallax={parallax}>
        {COLUMNS.map((c, i) => (
          <div key={i} className="col" style={{ "--col-bg": c.background, "--col-delay": c.delay } as CSSProperties} />
        ))}
      </div>
      {/* Lapisan gelap di bawah cahaya dan notch, supaya potongan notch tidak ikut menggelap (landing). */}
      {shade && <div className="hero-shade" />}
      <div className="sweep" />
      <div className="glow" />
      {notch && (
        <>
          <div className="notch-edge" />
          <div className="notch" />
        </>
      )}
    </div>
  );
}
