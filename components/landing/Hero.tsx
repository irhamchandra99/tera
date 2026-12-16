/** Bagian pembuka: latar gelap yang terus beranimasi, header, judul, dua tombol, dan tiga kartu contoh. */
import Link from "next/link";
import { HeroBackground } from "@/components/motion/HeroBackground";
import { PauseWhenHidden } from "@/components/motion/PauseWhenHidden";
import { T } from "@/lib/text";
import { HeroCards } from "./HeroCards";
import { LandingHeader } from "./LandingHeader";

export function Hero() {
  const t = T.landing.hero;
  return (
    <section id="beranda" className="landing-hero" data-parallax-scope="top" data-testid="landing-hero">
      <HeroBackground notch shade parallax={0.25} />
      <PauseWhenHidden />
      <LandingHeader />
      <div className="landing-hero-content">
        <div data-parallax="-0.08">
          <p className="landing-hero-pill">
            {t.pillStart}
            <span>{t.pillAccent}</span>
          </p>
          <h1>{t.title}</h1>
          <p className="landing-hero-text">{t.text}</p>
          <div className="landing-hero-actions">
            <Link href="/signup" className="pill-button">
              {t.start}
              <span aria-hidden="true">→</span>
            </Link>
            <a href="#cek-laporan" className="pill-ghost">
              {t.check}
            </a>
          </div>
        </div>
        <HeroCards />
      </div>
    </section>
  );
}
