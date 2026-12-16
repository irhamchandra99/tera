/** Enam kartu fitur. Pembungkus <li> yang muncul saat scroll, kartu di dalamnya yang terangkat saat hover. */
import type { ReactNode } from "react";
import { reveal } from "@/components/motion/reveal-props";
import { T } from "@/lib/text";
import { SectionHead } from "./SectionHead";

/** Ikon garis buatan sendiri (jalur dari docs/mockup/Main.dc.html). */
const ICONS: Record<keyof typeof T.landing.features.items, ReactNode> = {
  seal: (
    <>
      <rect x="5" y="10" width="14" height="10" rx="2" />
      <path d="M8 10V7a4 4 0 018 0v3" />
    </>
  ),
  record: <path d="M4 7h16M4 12h10M4 17h7" />,
  prive: <path d="M12 3v18M17 7H9.5a3 3 0 000 6h5a3 3 0 010 6H6" />,
  costs: <path d="M4 19V5M4 19h16M8 15l4-4 3 3 5-6" />,
  channels: <path d="M3 7h18v10H3zM7 12h.01M17 12h.01M12 9.5a2.5 2.5 0 110 5 2.5 2.5 0 010-5z" />,
  alerts: (
    <>
      <path d="M12 3l9 16H3z" />
      <path d="M12 10v4M12 17v.5" />
    </>
  ),
};

const KEYS = Object.keys(ICONS) as (keyof typeof ICONS)[];

export function Features() {
  const t = T.landing.features;
  return (
    <div className="landing-features" data-parallax-scope="center">
      <div className="landing-features-glow" data-parallax="0.12" aria-hidden="true" />
      <section id="fitur" className="landing-section">
        <SectionHead pill={t.pill} title={t.title} text={t.text} />
        <ul className="feature-grid">
          {KEYS.map((key, i) => (
            <li key={key} {...reveal("scale", i + 2)}>
              <div className={`feature-card${key === "seal" ? " is-dark" : ""}`}>
                <span className="feature-icon" aria-hidden="true">
                  <svg
                    viewBox="0 0 24 24"
                    width="22"
                    height="22"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    focusable="false"
                  >
                    {ICONS[key]}
                  </svg>
                </span>
                <h3>{t.items[key].title}</h3>
                <p>{t.items[key].text}</p>
                {key === "seal" && (
                  <a href="#cara-kerja">
                    {t.more}
                    <span aria-hidden="true"> →</span>
                  </a>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
