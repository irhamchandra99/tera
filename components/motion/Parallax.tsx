"use client";

import { useEffect } from "react";

/**
 * Parallax ringan landing page (docs/DESIGN.md bagian 8.4). Diletakkan sekali di halaman; tidak merender apa pun.
 * Elemen bergerak diberi `data-parallax="<kecepatan>"`, dan section-nya `data-parallax-scope`:
 *  - "top": geser 0 saat tepi atas section ada di tepi atas layar (hero, jadi posisi awal tidak berubah);
 *  - "center": geser 0 saat tengah section ada di tengah layar.
 * Satu listener scroll pasif + requestAnimationFrame, hanya menulis `transform`, dan hanya menghitung section
 * yang sedang terlihat. Jangan memberi data-parallax pada elemen yang transform-nya sudah dipakai CSS.
 */

export const PARALLAX_MAX = 80;

/** Geser vertikal (px) untuk jarak gulir `distance`, dibatasi ±PARALLAX_MAX. */
export function parallaxOffset(speed: number, distance: number): number {
  const y = speed * distance;
  if (!Number.isFinite(y)) return 0;
  return Math.max(-PARALLAX_MAX, Math.min(PARALLAX_MAX, y));
}

/** Jarak gulir section relatif terhadap titik diamnya. */
export function parallaxDistance(anchor: string | undefined, rect: { top: number; height: number }, viewportHeight: number): number {
  if (anchor === "top") return Math.max(0, -rect.top);
  return viewportHeight / 2 - (rect.top + rect.height / 2);
}

type Scope = { el: HTMLElement; items: { el: HTMLElement; speed: number }[] };

function collectScopes(): Scope[] {
  return Array.from(document.querySelectorAll<HTMLElement>("[data-parallax-scope]"), (el) => ({
    el,
    items: Array.from(el.querySelectorAll<HTMLElement>("[data-parallax]"), (item) => ({ el: item, speed: Number(item.dataset.parallax) })),
  }));
}

/** Menyalakan parallax; mengembalikan fungsi untuk mematikan dan mengembalikan transform ke none. */
function startParallax(): () => void {
  const scopes = collectScopes();
  const visible = new Set<Element>();
  let frame = 0;

  const update = () => {
    frame = 0;
    // Baca semua posisi dulu, baru menulis, supaya browser tidak menghitung tata letak berulang.
    const measured = scopes
      .filter((s) => visible.has(s.el))
      .map((s) => ({ items: s.items, distance: parallaxDistance(s.el.dataset.parallaxScope, s.el.getBoundingClientRect(), window.innerHeight) }));
    for (const { items, distance } of measured) {
      for (const { el, speed } of items) el.style.transform = `translate3d(0, ${parallaxOffset(speed, distance).toFixed(2)}px, 0)`;
    }
  };
  const schedule = () => {
    if (frame === 0 && visible.size > 0) frame = requestAnimationFrame(update);
  };

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) visible.add(entry.target);
        else visible.delete(entry.target);
      }
      schedule();
    },
    { rootMargin: "100px 0px" },
  );
  scopes.forEach((s) => observer.observe(s.el));
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule);

  return () => {
    observer.disconnect();
    window.removeEventListener("scroll", schedule);
    window.removeEventListener("resize", schedule);
    cancelAnimationFrame(frame);
    for (const { items } of scopes) for (const { el } of items) el.style.transform = "none";
  };
}

export function Parallax() {
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const allowed = window.matchMedia("(min-width: 900px) and (prefers-reduced-motion: no-preference)");
    let stop: (() => void) | null = null;
    const apply = () => {
      stop?.();
      stop = allowed.matches ? startParallax() : null;
    };
    apply();
    allowed.addEventListener("change", apply);
    return () => {
      allowed.removeEventListener("change", apply);
      stop?.();
    };
  }, []);

  return null;
}
