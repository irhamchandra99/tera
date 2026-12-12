/** Dua ilustrasi hasil verifikasi: cocok (masuk dari kiri) dan tidak cocok (masuk dari kanan). Data contoh. */
import { reveal } from "@/components/motion/reveal-props";
import { T } from "@/lib/text";
import { SectionHead } from "./SectionHead";

function ExampleCard({ kind }: { kind: "match" | "mismatch" }) {
  const t = T.landing.examples;
  const c = t[kind];
  return (
    <article className={`example-card is-${kind}`} data-testid={`example-${kind}`} {...reveal(kind === "match" ? "left" : "right", 2)}>
      <div className="example-status">
        <span className="example-icon" aria-hidden="true">
          <svg
            viewBox="0 0 24 24"
            width="22"
            height="22"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            focusable="false"
          >
            <path d={kind === "match" ? "M5 12.5l4.5 4.5L19 7.5" : "M7 7l10 10M17 7L7 17"} />
          </svg>
        </span>
        <div>
          <h3>{c.title}</h3>
          <p>{c.text}</p>
        </div>
      </div>
      <table>
        <thead>
          <tr>
            <th scope="col">{t.sample}</th>
            <th scope="col">{t.sealed}</th>
            <th scope="col">{t.current}</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">{t.amountLabel}</th>
            <td>{c.sealedAmount}</td>
            <td>{c.currentAmount}</td>
          </tr>
          <tr>
            <th scope="row">{t.hashLabel}</th>
            <td>
              <code>{c.sealedHash}</code>
            </td>
            <td>
              <code>{c.currentHash}</code>
            </td>
          </tr>
        </tbody>
      </table>
    </article>
  );
}

export function VerifyExamples() {
  const t = T.landing.examples;
  return (
    <section id="contoh-verifikasi" className="landing-section landing-examples">
      <SectionHead pill={t.pill} title={t.title} text={t.text} />
      <div className="example-grid">
        <ExampleCard kind="match" />
        <ExampleCard kind="mismatch" />
      </div>
    </section>
  );
}
