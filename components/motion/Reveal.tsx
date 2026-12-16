"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * Animasi muncul saat scroll (docs/DESIGN.md bagian 8.3).
 * `<RevealRoot>` menambah kelas `reveal-ready` ke dirinya saat mount, lalu satu IntersectionObserver
 * memberi kelas `is-visible` saat `[data-reveal]` masuk layar (15%) dan menghapusnya saat elemen sudah keluar
 * penuh, jadi animasi berulang dari atas maupun bawah. Elemen yang keluar lewat atas diberi `from-above` supaya
 * posisi sembunyinya bergeser menjauhi layar; kalau bergeser ke bawah, elemen masuk layar lagi dan berkedip.
 * Tanpa JavaScript, kelas `reveal-ready` tidak ada sehingga konten tetap terlihat.
 * Props elemennya dari `reveal()` di reveal-props.ts.
 */

/** Bagian elemen yang harus terlihat sebelum animasi muncul dimulai. */
const SHOW_RATIO = 0.15;

export function RevealRoot({ children, className }: { children?: ReactNode; className?: string }) {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const { classList } = entry.target;
          if (!entry.isIntersecting) {
            classList.remove("is-visible");
            classList.toggle("from-above", entry.boundingClientRect.top < 0);
          } else if (entry.intersectionRatio >= SHOW_RATIO) {
            classList.add("is-visible");
          }
        }
      },
      // Ambang 0 diperlukan supaya observer juga memberi tahu saat elemen keluar penuh.
      { threshold: [0, SHOW_RATIO] },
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
