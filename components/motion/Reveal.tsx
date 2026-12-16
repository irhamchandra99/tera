"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * Animasi muncul saat scroll (docs/DESIGN.md bagian 8.3), berulang setiap kali elemen masuk layar lagi.
 * `<RevealRoot>` menambah kelas `reveal-ready` ke dirinya saat mount, lalu memakai dua IntersectionObserver:
 *  - `show`: memberi `is-visible` begitu bagian mana pun dari `[data-reveal]` masuk area layar
 *    (dikurangi 10% di bawah, supaya animasi terlihat). Tidak memakai rasio luas, karena elemen yang lebih
 *    tinggi dari layar tidak pernah mencapai rasio tertentu dan akan tersembunyi selamanya.
 *  - `hide`: menghapus `is-visible` hanya saat elemen sudah keluar PENUH dari layar. Elemen yang keluar lewat
 *    atas diberi `from-above` supaya posisi sembunyinya bergeser menjauhi layar.
 * Tanpa JavaScript, kelas `reveal-ready` tidak ada sehingga konten tetap terlihat.
 * Props elemennya dari `reveal()` di reveal-props.ts.
 */
export function RevealRoot({ children, className }: { children?: ReactNode; className?: string }) {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof IntersectionObserver === "undefined") return;

    const show = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.remove("from-above");
          entry.target.classList.add("is-visible");
        }
      },
      { rootMargin: "0px 0px -10% 0px", threshold: 0 },
    );
    const hide = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) continue;
          entry.target.classList.remove("is-visible");
          entry.target.classList.toggle("from-above", entry.boundingClientRect.top < 0);
        }
      },
      { threshold: 0 },
    );

    const items = root.querySelectorAll("[data-reveal]");
    items.forEach((el) => {
      show.observe(el);
      hide.observe(el);
    });
    root.classList.add("reveal-ready");

    return () => {
      show.disconnect();
      hide.disconnect();
      root.classList.remove("reveal-ready");
      items.forEach((el) => el.classList.remove("is-visible", "from-above"));
    };
  }, []);

  return (
    <div ref={rootRef} className={className}>
      {children}
    </div>
  );
}
