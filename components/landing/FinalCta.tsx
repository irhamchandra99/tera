/** Ajakan daftar di atas latar hero yang juga terus beranimasi (tanpa potongan heksagon). */
import Link from "next/link";
import { HeroBackground } from "@/components/motion/HeroBackground";
import { PauseWhenHidden } from "@/components/motion/PauseWhenHidden";
import { reveal } from "@/components/motion/reveal-props";
import { T } from "@/lib/text";

export function FinalCta() {
  const t = T.landing.cta;
  return (
    <section className="landing-section landing-cta">
      <div className="cta-panel" data-parallax-scope="center">
        <HeroBackground shade parallax={0.2} />
        <PauseWhenHidden />
        <div className="cta-content">
          <h2 {...reveal("up", 0)}>{t.title}</h2>
          <p {...reveal("up", 1)}>{t.text}</p>
          <div {...reveal("up", 2)}>
            <Link href="/signup" className="pill-button">
              {t.button}
              <span aria-hidden="true">→</span>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
