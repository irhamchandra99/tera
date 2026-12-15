"use client";
/** Tombol ikon untuk menyalin satu nilai ke papan klip. Hanya keadaan tampilan, tanpa data. */
import { useEffect, useState } from "react";
import { T } from "@/lib/text";

export interface CopyButtonProps {
  /** Nilai yang disalin; fungsi bila baru bisa dihitung di browser saat diklik (mis. URL lengkap). */
  value: string | (() => string);
  label: string;
  /** Tampilkan juga teks "Tersalin" sebentar di samping ikon. */
  showStatus?: boolean;
}

export function CopyButton({ value, label, showStatus = false }: CopyButtonProps) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  useEffect(() => {
    if (state === "idle") return;
    const timer = setTimeout(() => setState("idle"), 2000);
    return () => clearTimeout(timer);
  }, [state]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(typeof value === "function" ? value() : value);
      setState("copied");
    } catch {
      setState("failed");
    }
  }

  const text = state === "copied" ? T.verify.copied : state === "failed" ? T.verify.copyFailed : T.verify.copy(label);
  const button = (
    <button type="button" className={`copy-button is-${state}`} onClick={copy} aria-label={text} title={text}>
      <svg
        viewBox="0 0 24 24"
        width="16"
        height="16"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
      >
        {state === "copied" ? (
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        ) : state === "failed" ? (
          <path d="M7 7l10 10M17 7L7 17" />
        ) : (
          <>
            <rect x="9" y="9" width="11" height="11" rx="2" />
            <path d="M5 15H4.5A1.5 1.5 0 0 1 3 13.5v-9A1.5 1.5 0 0 1 4.5 3h9A1.5 1.5 0 0 1 15 4.5V5" />
          </>
        )}
      </svg>
    </button>
  );
  if (!showStatus) return button;
  return (
    <>
      {button}
      <span className={`copy-status is-${state}`} role="status">
        {state === "idle" ? "" : text}
      </span>
    </>
  );
}
