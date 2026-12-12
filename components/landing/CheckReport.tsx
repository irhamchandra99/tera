"use client";
/** Kolom "Cek keaslian laporan": ID dokumen -> halaman verifikasi publik /v/<docId> (SPEC 15.3). */
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { reveal } from "@/components/motion/reveal-props";
import { T } from "@/lib/text";
import { verifyPath } from "./verify-path";

export function CheckReport() {
  const t = T.landing.check;
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [docId, setDocId] = useState("");
  const [empty, setEmpty] = useState(false);

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    const path = verifyPath(docId);
    if (!path) {
      setEmpty(true);
      inputRef.current?.focus();
      return;
    }
    router.push(path);
  }

  return (
    <section id="cek-laporan" className="landing-section landing-check">
      <div className="check-card" {...reveal("fade", 0)}>
        <div>
          <h2>{t.title}</h2>
          <p>{t.text}</p>
        </div>
        <form onSubmit={onSubmit} noValidate data-testid="check-report-form">
          <label htmlFor="check-doc-id">{t.label}</label>
          <div className="check-row">
            <input
              ref={inputRef}
              id="check-doc-id"
              type="text"
              value={docId}
              onChange={(event) => {
                setDocId(event.target.value);
                setEmpty(false);
              }}
              placeholder={t.placeholder}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              aria-invalid={empty}
              aria-describedby={empty ? "check-doc-id-error" : undefined}
              data-testid="check-report-input"
            />
            <button type="submit" data-testid="check-report-submit">
              {t.submit}
            </button>
          </div>
          {empty && (
            <p id="check-doc-id-error" className="field-error" role="alert" data-testid="check-report-error">
              {t.empty}
            </p>
          )}
        </form>
      </div>
    </section>
  );
}
