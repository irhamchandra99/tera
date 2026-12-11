"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";

/**
 * Animasi muncul saat scroll (docs/DESIGN.md bagian 8.3).
 * `<RevealRoot>` menambah kelas `reveal-ready` ke dirinya saat mount, lalu satu IntersectionObserver
 * memberi kelas `is-visible` pada setiap `[data-reveal]` di dalamnya dan berhenti mengamati elemen itu
 * (animasi hanya sekali). Tanpa JavaScript, kelas `reveal-ready` tidak ada sehingga konten tetap terlihat.
 */

export type RevealKind = "up" | "fade" | "scale" | "left" | "right" | "line";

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

export function RevealRoot({ children, className }: { children?: ReactNode; className?: string }) {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      },
      { threshold: 0.15, rootMargin: "0px 0px -8% 0px" },
    );
    root.querySelectorAll("[data-reveal]").forEach((el) => observer.observe(el));
    root.classList.add("reveal-ready");

    return () => {
      observer.disconnect();
      root.classList.remove("reveal-ready");
    };
  }, []);

  return (
    <div ref={rootRef} className={className}>
      {children}
    </div>
  );
}
