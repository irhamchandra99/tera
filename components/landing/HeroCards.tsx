/**
 * Tiga kartu hero berisi data contoh (docs/DESIGN.md bagian 8.2). Tiap kartu adalah tautan ke bagian
 * yang menjelaskannya, jadi bisa dipilih dengan keyboard dan mendapat efek yang sama dengan hover.
 * `.hero-slot` digeser parallax (dan menjadi area sentuh), `.hero-float` melayang, dan `.hero-card` yang terangkat:
 * dipisah supaya animasinya tidak saling menimpa.
 */
import { T } from "@/lib/text";

export function HeroCards() {
  const t = T.landing.cards;
  return (
    <div className="hero-cards" role="group" aria-label={t.label}>
      <div className="hero-slot is-side" data-parallax="0.06">
        <a href="#fitur" className="hero-card hero-profit" data-testid="hero-card-profit">
          <span className="hero-card-title">{t.profitTitle}</span>
          <span className="hero-card-note">{t.profitNote}</span>
          <span className="hero-amount">
            {t.profitValue} <span className="hero-change">{t.profitChange}</span>
          </span>
          <span className="hero-prive">
            <span>{t.priveLabel}</span>
            <strong>{t.priveValue}</strong>
          </span>
        </a>
      </div>

      <div className="hero-slot" data-parallax="-0.04">
        <div className="hero-float">
          <a href="#cara-kerja" className="hero-card hero-sealed" data-testid="hero-card-sealed">
            <span className="hero-sealed-pill">{t.sealedPill}</span>
            <span className="hero-sealed-title">
              {t.sealedStart}
              <em>{t.sealedAccent}</em>
            </span>
            <span className="hero-sealed-row">
              <span className="hero-seal">
                <span>{t.sealedCount}</span>
              </span>
              <span>{t.sealedText}</span>
            </span>
            <span className="hero-hash">
              <span>{t.hashLabel}</span>
              <code>{t.hashValue}</code>
              <span className="hero-qr">
                <i aria-hidden="true" />
                <span>{t.qrText}</span>
              </span>
            </span>
          </a>
        </div>
      </div>

      <div className="hero-slot is-side" data-parallax="0.1">
        <a href="#contoh-verifikasi" className="hero-card hero-verify" data-testid="hero-card-verify">
          <span className="hero-verify-pill">{t.verifyPill}</span>
          <span className="hero-verify-label">{t.verifyData}</span>
          <span className="hero-match">{t.verifyMatch}</span>
          <span className="hero-verify-label">{t.verifyPdf}</span>
          <span className="hero-match">{t.verifyMatch}</span>
          <span className="hero-verify-text">{t.verifyText}</span>
        </a>
      </div>
    </div>
  );
}
