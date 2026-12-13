"use client";
/** Kolom "Cek keaslian laporan": ID dokumen -> halaman verifikasi publik /v/<docId> (SPEC 15.3). */
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { reveal } from "@/components/motion/reveal-props";
import { T } from "@/lib/text";
import { verifyPath } from "./verify-path";

export function CheckReport() {
  const t = T.landing.check;
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [docId, setDocId] = useState("");
  const [empty, setEmpty] = useState(false);
  // isPending stays true until the /v/<docId> navigation finishes (router.push inside a transition).
  const [isPending, startTransition] = useTransition();
  // Blocks a second submit (double click, repeated Enter) before isPending reaches the next render.
  const submittingRef = useRef(false);

  useEffect(() => {
    // Navigation ended without leaving this page (e.g. it failed): allow a new attempt.
    if (!isPending) submittingRef.current = false;
  }, [isPending]);

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (submittingRef.current || isPending) return;
    const path = verifyPath(docId);
    if (!path) {
      setEmpty(true);
      inputRef.current?.focus();
      return;
    }
    submittingRef.current = true;
    startTransition(() => {
      router.push(path);
    });
  }

  return (
    <section id="cek-laporan" className="landing-section landing-check">
      <div className="check-card" {...reveal("fade", 0)}>
        <div>
          <h2>{t.title}</h2>
          <p>{t.text}</p>
        </div>
        <form onSubmit={onSubmit} noValidate aria-busy={isPending} data-testid="check-report-form">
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
              disabled={isPending}
              aria-invalid={empty}
              aria-describedby={empty ? "check-doc-id-error" : undefined}
              data-testid="check-report-input"
            />
            <button type="submit" className="check-submit" disabled={isPending} aria-busy={isPending} data-testid="check-report-submit">
              {/* Both labels share one grid cell, so the button keeps its width while loading. */}
              <span className="check-submit-idle">{t.submit}</span>
              <span className="check-submit-busy" aria-hidden="true">
                <span className="spinner spinner-on-primary" />
                {t.checking}
              </span>
            </button>
          </div>
          <p className="sr-only" role="status" aria-live="polite">
            {isPending ? t.checking : ""}
          </p>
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
