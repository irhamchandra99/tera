"use client";

import { useEffect, useRef } from "react";

/**
 * Hemat baterai (docs/DESIGN.md bagian 8.1): memberi atribut `data-paused` pada elemen induknya
 * saat elemen itu tidak terlihat di layar atau tab browser tidak aktif. CSS di globals.css lalu
 * menjeda semua animasi di dalamnya.
 *
 * Pakai dengan meletakkannya di dalam elemen hero:
 *   <section className="hero"><HeroBackground notch /><PauseWhenHidden />...</section>
 */
export function PauseWhenHidden() {
  const markerRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const target = markerRef.current?.parentElement;
    if (!target) return;

    let onScreen = true;
    const update = () => {
      const paused = !onScreen || document.visibilityState === "hidden";
      if (paused) target.setAttribute("data-paused", "");
      else target.removeAttribute("data-paused");
    };

    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== "undefined") {
      observer = new IntersectionObserver((entries) => {
        onScreen = entries.some((e) => e.isIntersecting);
        update();
      });
      observer.observe(target);
    }
    document.addEventListener("visibilitychange", update);
    update();

    return () => {
      observer?.disconnect();
      document.removeEventListener("visibilitychange", update);
      target.removeAttribute("data-paused");
    };
  }, []);

  return <span ref={markerRef} hidden />;
}
