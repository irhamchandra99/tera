/**
 * Helper animasi scroll (docs/DESIGN.md bagian 8.3). Dipisah dari Reveal.tsx karena file itu "use client",
 * sedangkan helper ini dipanggil komponen server (bagian-bagian landing page).
 */
import type { CSSProperties } from "react";

export type RevealKind = "up" | "fade" | "scale" | "left" | "right";

/** Urutan maksimum supaya jeda tidak terlalu lama (DESIGN.md 8.3). */
const MAX_ORDER = 6;

/**
 * Props untuk elemen yang ikut animasi muncul, misalnya `<h2 {...reveal("up", 0)}>`.
 * Catatan: helper ini mengisi `style`; jangan memberi `style` lain pada elemen yang sama.
 */
export function reveal(kind: RevealKind = "up", i = 0): { "data-reveal": RevealKind; style: CSSProperties } {
  const order = Math.max(0, Math.min(MAX_ORDER, Math.round(i)));
  return { "data-reveal": kind, style: { "--i": order } as CSSProperties };
}
