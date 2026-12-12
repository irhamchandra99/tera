/** Tiga langkah Catat, Segel, Verifikasi, muncul berurutan saat digulir. */
import { reveal } from "@/components/motion/reveal-props";
import { T } from "@/lib/text";
import { SectionHead } from "./SectionHead";

export function HowItWorks() {
  const t = T.landing.how;
  return (
    <div className="landing-band">
      <section id="cara-kerja" className="landing-section">
        <SectionHead pill={t.pill} title={t.title} text={t.text} />
        <ol className="step-grid">
          {t.steps.map((step, i) => (
            <li key={step.title}>
              <div className="step-card" {...reveal("up", i)}>
                <span className="step-number" aria-hidden="true">
                  {i + 1}
                </span>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
