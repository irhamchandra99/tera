# Audit TeraRegistry: ringkasan laporan solidity-auditor (Pashov)

- Berkas yang diaudit: `contracts/src/TeraRegistry.sol`
- Tanggal pemindaian: 6 Desember 2026 (stamp `20261206-031608`)
- Alat: skill `solidity-auditor` dari `pashov/skills` (versi 4.1), 1 pass, 12 agen (model Opus), tanpa `--loop`
- Laporan lengkap mentah: `.solidity-auditor/runs/20261206-031608/full-report.md` (lokal, tidak masuk repositori)

## Hasil alat

- Temuan (FINDING): **0**
- Lead (jejak untuk diperiksa manual): **3**

| ID | Lokasi | Ringkasan lead dari alat |
|---|---|---|
| L-1 | `TeraRegistry.seal` | Jika backend membatalkan segel saat receipt gagal didapat (SPEC 5 langkah 9), transaksi yang tetap ter-mine kemudian meninggalkan `docId` di chain tanpa laporan. Dilaporkan oleh 2 agen. |
| L-2 | `TeraRegistry.seal` | Seal on-chain tidak mengikat `docId` ke usaha tertentu; pemetaan `docId` ke usaha hanya ada di tabel `reports`. |
| L-3 | `TeraRegistry.getSeal` | `docId` di-hash sebagai byte mentah tanpa normalisasi, sehingga `"ABC"`, `"abc"`, dan `"abc "` adalah tiga catatan berbeda. |

### Ditolak oleh gerbang penilaian alat (tidak masuk laporan)

| ID | Ringkasan | Alasan ditolak |
|---|---|---|
| R-1 | Pemegang kunci owner dapat menyegel `docId` masa depan dengan hash palsu, dan seal tidak bisa dicabut (5 agen). | Aksi admin tanpa jalur penyerang tanpa hak istimewa. Tidak bisa dicabut adalah desain (SPEC 14.2). |
| R-2 | `sealedAt` sekaligus menjadi penanda "sudah ada"; blok dengan `block.timestamp == 0` membuat seal bisa ditimpa. | Mustahil di jaringan nyata (hanya genesis). |
| R-3 | `seal` tidak memeriksa format `docId` (`TERA-` + 8 karakter). | Hanya owner yang memanggil `seal`; kesalahan owner sendiri. |

## Penilaian mandiri

| ID | Ringkasan | Severity | Valid? | Alasan | Usulan perbaikan |
|---|---|---|---|---|---|
| L-1 | Seal yatim jika backend rollback setelah receipt timeout | Low (operasional) | Valid, tetapi di backend, bukan di kontrak | Tidak merusak integritas: seal yatim tidak dirujuk baris `reports` mana pun, jadi tidak pernah tampil di halaman verifikasi. Dampaknya hanya catatan sampah di chain dan biaya gas. | Tanpa perubahan kontrak. Di backend (Fase 2): saat receipt gagal/timeout, panggil `getSeal(docId)` sebelum rollback; jika `sealedAt != 0` dan hash cocok, lanjutkan langkah 8 alih-alih membatalkan. Catat di SPEC 5 langkah 9. |
| L-2 | `docId` tidak terikat ke usaha di chain | Informational | False positive | SPEC 6.1 langkah 3 menghitung ulang `dataHash` dari data usaha di database lalu membandingkannya dengan on-chain. Jika `doc_id` sebuah baris ditukar ke `docId` usaha lain, hasilnya "tidak cocok". Selain itu, menulis `reports` butuh service role. Mengikat usaha di chain melanggar aturan "blockchain hanya menerima hash". | Tidak ada. |
| L-3 | `docId` tidak dinormalisasi | Informational | False positive untuk kontrak | `docId` dibuat server (`TERA-` + 8 huruf besar/angka). Halaman `/v/[docId]` mencari `reports` dulu, lalu memanggil `getSeal` dengan nilai `doc_id` dari database, bukan dari input mentah. Normalisasi on-chain menambah gas tanpa manfaat. | Tanpa perubahan kontrak. Di backend: validasi `docId` dengan regex `^TERA-[A-Z0-9]{8}$` sebelum query, dan selalu kirim nilai dari database ke `getSeal`. |
| R-1 | Kunci owner bocor bisa menyegel hash palsu, tidak bisa dicabut | Informational (risiko kunci) | Valid sebagai risiko operasional, bukan bug kontrak | Penyerang perlu kunci owner. `docId` acak 36^8 (sekitar 2,8 × 10^12) membuat penyerobotan `docId` masa depan tidak praktis. Seal palsu tidak punya baris `reports`, jadi tidak tampil di verifikasi. | Tanpa perubahan kontrak. Kunci hanya di server, wallet khusus testnet; jika bocor, pindahkan owner lewat `transferOwnership` + `acceptOwnership`. |
| R-2 | `block.timestamp == 0` | — | False positive | Tidak terjadi di Sepolia. | Tidak ada. |
| R-3 | Format `docId` tidak dicek on-chain | Informational | False positive | Sama dengan L-3. | Tidak ada. |

**Kesimpulan:** tidak ada temuan valid yang memerlukan perubahan kontrak. Dua catatan (L-1, L-3) adalah pekerjaan backend Fase 2.

## Hasil audit otomatis

- **Tanggal:** 6 Desember 2026
- **Alat:** skill `solidity-auditor` dari `pashov/skills` (versi 4.1), 1 pass, 12 agen (model Opus), tanpa `--loop`
- **Cakupan:** `contracts/src/TeraRegistry.sol` (dependensi OpenZeppelin v5.7.0 hanya dibaca sebagai konteks)
- **Hasil:** 0 temuan, 3 lead (L-1, L-2, L-3)
- **Keputusan pemilik proyek:** tidak ada perubahan kontrak, tidak ada tes regresi Foundry, tidak ada audit ulang. Kontrak dan tes tetap seperti saat dipindai (26 tes lulus, coverage 100%).

| ID | Penilaian | Status |
|---|---|---|
| L-1 | Valid, Low, di backend | **Ditangani di spesifikasi.** `docs/SPEC.md` bagian 5 langkah 7 sampai 10 dan 5.2: `tx_hash` disimpan sebagai laporan `pending` sebelum menunggu receipt; saat timeout tidak ada rollback, melainkan `getSeal(docId)` dengan pencocokan hash persis; `AlreadySealed` dengan hash sama dianggap sukses (idempoten), hash berbeda menjadi `SEAL_CONFLICT`. Skema `reports` mendapat kolom `status` (bagian 4) dan trigger 4.1 mengunci periode selama `pending`. Implementasi menunggu Fase 2. |
| L-2 | False positive, Informational | **Ditutup tanpa tindakan.** Pemeriksaan data di SPEC 6.1 langkah 3 sudah mendeteksi `doc_id` yang ditukar. |
| L-3 | False positive untuk kontrak, Informational | **Ditangani di spesifikasi.** `docs/SPEC.md` 6.1 langkah 1: validasi `^TERA-[A-Z0-9]{8}$` tanpa normalisasi, dan `getSeal` selalu dipanggil dengan `doc_id` dari baris `reports`. Implementasi menunggu Fase 2. |

Tidak ada temuan valid yang terbuka pada kontrak.

> **Catatan:** ini hasil alat otomatis berbasis AI, bukan audit formal. Alat semacam ini tidak dapat menjamin tidak adanya kerentanan. Kontrak hanya di-deploy ke Sepolia testnet dan tidak menyimpan dana.
