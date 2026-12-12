/**
 * Tata letak dua kolom untuk halaman masuk, daftar, dan onboarding (docs/DESIGN.md bagian 6, artboard "Masuk").
 * Kiri: panel hero gelap beranimasi + lapisan gelap; logo di atas, lalu pil, judul, paragraf, dan catatan kecil di bawah.
 * Kanan: isi halaman (form) di atas pola kisi. Di ponsel panel kiri disembunyikan dan logo kecil tampil di atas form.
 * Display only: hanya membungkus children, tanpa logika.
 */
import Image from "next/image";
import type { ReactNode } from "react";
import { T } from "@/lib/text";
import { HeroBackground } from "./motion/HeroBackground";
import { PauseWhenHidden } from "./motion/PauseWhenHidden";

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="auth-layout">
      <aside className="auth-hero">
        <HeroBackground />
        <div className="auth-hero-shade" aria-hidden="true" />
        <PauseWhenHidden />
        <div className="auth-hero-content">
          <Image className="auth-logo" src="/tera-logo.png" alt={T.appName} width={900} height={221} priority />
          <div className="auth-hero-copy">
            <span className="auth-pill">{T.auth.heroPill}</span>
            <p className="auth-hero-title">{T.auth.heroTitle}</p>
            <p className="auth-hero-text">{T.auth.heroText}</p>
            <p className="auth-hero-foot">{T.auth.footnote}</p>
          </div>
        </div>
      </aside>
      <div className="auth-side">
        <Image className="auth-logo-mobile" src="/tera-logo.png" alt={T.appName} width={900} height={221} loading="eager" />
        {children}
      </div>
    </div>
  );
}
