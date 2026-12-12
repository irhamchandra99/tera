/**
 * Hash atau alamat panjang. Dipotong di tengah hanya lewat CSS: teks di DOM (dan atribut title)
 * selalu nilai lengkap. `full` menampilkan semuanya, dipakai saat dua hash berbeda supaya
 * perbedaannya tidak tersembunyi di bagian yang terpotong. Display only.
 */
import { CopyButton } from "./CopyButton";

const TAIL = 8;

export function HashText({ value, full = false }: { value: string; full?: boolean }) {
  return (
    <code className={`hash-text${full ? " is-full" : ""}`} title={value}>
      {full ? (
        value
      ) : (
        <>
          <span className="hash-head">{value.slice(0, -TAIL)}</span>
          <span>{value.slice(-TAIL)}</span>
        </>
      )}
    </code>
  );
}

export function HashValue({ value, label, full }: { value: string; label: string; full?: boolean }) {
  return (
    <span className="hash-value">
      <HashText value={value} full={full} />
      <CopyButton value={value} label={label} />
    </span>
  );
}
