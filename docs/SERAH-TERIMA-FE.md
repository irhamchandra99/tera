# Serah Terima Frontend (tampilan polos, 7 Des 2026)

Semua fungsi sudah jalan, tampilannya sengaja polos. Tugasmu: mempercantik tampilan tanpa mengubah logika.

## Menjalankan

```
npm install
npm run dev
```
Buka http://localhost:3000. File `.env.local` minta ke Irham (jangan di-commit, jangan dibagikan). Akun untuk mencoba: akun demo dari Irham.

Sebelum menyerahkan perubahan, jalankan:
```
npm run typecheck
npm run lint
npm run test
```

## Halaman

| Rute | File halaman | Isi |
|---|---|---|
| `/login` | `app/(auth)/login/page.tsx` | Form masuk |
| `/signup` | `app/(auth)/signup/page.tsx` | Form daftar (lalu konfirmasi email, lalu masuk) |
| `/onboarding` | `app/onboarding/page.tsx` | Buat usaha: nama dan saldo kas awal |
| `/dashboard` | `app/(app)/dashboard/page.tsx` + `DashboardClient.tsx` | Peringatan, ringkasan bulan, pertumbuhan, per saluran, grafik 12 bulan, tabel angka |
| `/transactions` | `app/(app)/transactions/page.tsx` | Form catat/ubah transaksi, pemilih bulan, ringkasan bulan, daftar transaksi |
| `/reports` | `app/(app)/reports/page.tsx` | Pemilih bulan, tombol segel, daftar laporan |
| `/` | `app/page.tsx` | Sementara diarahkan ke `/dashboard` |
| `/v/[docId]` | `app/v/[docId]/page.tsx` (+ `PdfCheckSection.tsx`) | Verifikasi publik tanpa login: status segel, hash, tautan Etherscan, cek file PDF di browser |

`app/(app)/layout.tsx` adalah penjaga login dan header untuk semua halaman yang butuh login.

## Komponen (`components/`)

Semua komponen "bodoh": hanya menerima props lalu menampilkan. Ubah markup, kelas, dan tata letaknya sesukamu, asal **nama props dan `data-testid` tetap**.

| Komponen | Untuk apa |
|---|---|
| `AppHeader.tsx` | Bar atas: nama usaha, navigasi, email, tombol keluar |
| `LoginForm.tsx` | Form email dan kata sandi |
| `MonthPicker.tsx` | Pilih bulan (sebelumnya / berikutnya / input bulan) |
| `TransactionForm.tsx` | Form catat atau ubah transaksi |
| `TransactionTable.tsx` | Tabel transaksi satu bulan; bulan terkunci tanpa tombol ubah/hapus |
| `MonthSummary.tsx` | Total pemasukan, pengeluaran, prive, laba bersih, saldo kas awal/akhir |
| `SealPanel.tsx` | Tombol "Segel bulan ..." dan hasilnya |
| `ReportTable.tsx` | Daftar laporan: status, ID dokumen, tautan Etherscan, "Unduh PDF", "Periksa data", "Periksa status", "Kirim ulang" |
| `Notice.tsx` | Kotak pesan (error, info, sukses) |
| `SignupForm.tsx` | Form daftar |
| `OnboardingForm.tsx` | Form buat usaha |
| `AlertList.tsx` | Peringatan kas menipis dan lonjakan pengeluaran |
| `GrowthCards.tsx` | Pertumbuhan pemasukan, pengeluaran, laba bersih dibanding bulan sebelumnya |
| `ChannelTable.tsx` | Ringkasan per saluran (tunai, QRIS, transfer) |
| `MonthlyChart.tsx` | Grafik SVG 12 bulan (batang pemasukan/pengeluaran, garis laba). Warna lewat kelas CSS `.chart-in`, `.chart-out`, `.chart-profit`, `.chart-profit-dot`, `.chart-axis`, `.chart-label` |
| `MonthlyTable.tsx` | Angka yang sama dengan grafik dalam bentuk tabel |
| `VerifyResult.tsx` | Hasil verifikasi publik: status besar, penjelasan, hash, catatan blockchain |
| `PdfCheck.tsx` | Pilih file PDF dan hasil cek (asli / berbeda) |

## Kategori pengeluaran (8 Des 2026, aturan hash SPEC 4.0)
- Setiap transaksi jenis Pengeluaran wajib punya kategori: HPP (`hpp`), biaya tetap (`biaya_tetap`), atau biaya lain (`biaya_lain`). Kategori ikut di-hash, jadi HPP dan BEP di laporan ikut terlindungi segel.
- Form: pilihan kategori (`input-category`) hanya tampil untuk Pengeluaran dan wajib diisi; untuk Pemasukan dan Prive disembunyikan dan dikirim `null` oleh `lib/client/transaction-form.ts`. Jangan memindahkan aturan ini ke komponen.
- Daftar transaksi: kolom Kategori. Pengeluaran lama tanpa kategori tampil "Belum dikategorikan"; saat diubah, pengguna wajib memilih kategori. Bulan yang masih berisi pengeluaran tanpa kategori tidak bisa disegel (galat `SEAL_UNCATEGORIZED` dengan pesan yang menyebut transaksinya).
- Label ada di `lib/text.ts`: `T.categories` (panjang, untuk form), `T.categoriesShort` (pendek, untuk tabel), `T.form.category`, `T.list.category`, `T.list.uncategorized`.
- Dasbor dan PDF belum menampilkan HPP, laba kotor, dan BEP (langkah B2). Rumusnya sudah ada di `lib/metrics/costs.ts` (SPEC 16.6); hasilnya selalu berlabel "estimasi".

## Gaya dan teks
- Semua gaya ada di `app/globals.css`. Boleh diganti total, atau pindah ke CSS modules (`components/*.module.css`). Jangan menambah library UI tanpa izin Irham (aturan lomba: tanpa template).
- Semua teks ada di `lib/text.ts`. Kalau mau mengganti kata-kata, ubah di sana. Jangan menulis "mencegah manipulasi" atau "anti-korupsi"; pakai "terdeteksi jika berubah" atau "tidak berubah sejak disegel".

## `data-testid` yang wajib tetap ada

- **Login:** `login-form`, `login-email`, `login-password`, `login-submit`, `login-error`
- **Daftar:** `signup-form`, `signup-email`, `signup-password`, `signup-password-confirm`, `signup-submit`, `signup-error`, `signup-info`, `to-login`, `to-signup`
- **Onboarding:** `onboarding-form`, `onboarding-name`, `onboarding-opening-cash`, `onboarding-submit`, `onboarding-error`, `error-name`, `error-opening-cash`
- **Dasbor:** `dashboard`, `dashboard-loading`, `dashboard-error`, `alerts`, `alert-cash` dan `alert-spend` (atribut `data-kind`), `growth`, `growth-in`, `growth-out`, `growth-profit` (atribut `data-kind`), `growth-in-percent`, `growth-out-percent`, `growth-profit-percent`, `channel-summary`, `channel-row` (atribut `data-channel`), `monthly-chart`, `chart-month` (atribut `data-period`), `monthly-table`, `monthly-row`
- **Umum:** `page-loading`, `nav-dashboard`, `app-header`, `business-name`, `nav-transactions`, `nav-reports`, `logout-button`, `business-error`, `business-none`
- **Bulan:** `month-picker`, `month-previous`, `month-next`, `month-input`, `month-label`, `month-loading`, `month-error`
- **Form transaksi:** `transaction-form`, `input-date`, `input-type-in`, `input-type-out`, `input-type-prive`, `input-channel`, `input-category` (hanya tampil bila jenis = Pengeluaran; opsi `input-category-hpp`, `input-category-biaya_tetap`, `input-category-biaya_lain`), `input-item`, `input-quantity`, `input-amount`, `input-note`, `transaction-submit`, `transaction-cancel`, `transaction-feedback`, `error-date`, `error-type`, `error-channel`, `error-category`, `error-item`, `error-quantity`, `error-amount`, `error-note`
- **Daftar transaksi:** `transaction-list` (atribut `data-lock`), `lock-note`, `transaction-empty`, `transaction-row` (atribut `data-id`, `data-type`), `transaction-category` (atribut `data-category`: `hpp`, `biaya_tetap`, `biaya_lain`, atau kosong), `transaction-amount`, `transaction-edit`, `transaction-delete`, `transaction-locked`
- **Ringkasan:** `month-summary`, `sample-badge`, `summary-in`, `summary-out`, `summary-prive`, `summary-profit`, `summary-cash-open`, `summary-cash-close`, `summary-count`, `summary-negative-cash`
- **Verifikasi publik:** `verify-page`, `verify-result` (atribut `data-status`: `match`, `mismatch`, `pending`, `not-found`, `unavailable`, `rate-limited`), `verify-status`, `verify-explain`, `verify-doc-id`, `verify-kind`, `verify-period`, `verify-covered-until`, `verify-sealed-at`, `verify-data-hash`, `verify-file-hash`, `verify-tx`, `verify-etherscan`, `verify-contract`, `verify-on-chain`, `verify-on-chain-none`, `verify-chain-data-hash`, `verify-chain-file-hash`, `verify-chain-sealed-at`, `verify-honesty`, `pdf-check`, `pdf-unavailable`, `pdf-input`, `pdf-file-name`, `pdf-checking`, `pdf-result-match`, `pdf-result-mismatch`, `pdf-result-invalid`, `pdf-computed`
- **Unduh PDF (di `/reports`):** `report-download`, `report-download-error`
- **Cek data pemilik (di `/reports`):** `report-check-data`, `report-data-result` (atribut `data-result`: `match`, `mismatch`, `pending`, `not-sealed`, `unavailable`, `legacy-rules`, `error`)
- **Laporan:** `seal-panel`, `seal-button`, `seal-busy`, `seal-result`, `seal-error`, `seal-etherscan`, `report-list`, `report-empty`, `report-row` (atribut `data-status`, `data-doc-id`), `report-status`, `report-doc-id`, `report-etherscan`, `report-check`, `report-resend`, `report-loading`, `report-load-error`

## Yang boleh dan tidak boleh disentuh

**Boleh:** `components/`, `app/globals.css` (dan CSS modules baru di `components/`), teks di `lib/text.ts`.

**Jangan diubah** (tanya Irham dulu):
- `lib/client/`: logika halaman (data, hook, validasi)
- `app/(app)/**/page.tsx`, `app/(app)/layout.tsx`, `app/(auth)/login/page.tsx`: perekat antara logika dan komponen (boleh membungkus dengan elemen tata letak, tapi jangan mengubah hook dan props)
- `lib/hash/`, `lib/chain/`, `lib/seal/`, `lib/verify/`, `lib/reports/`, `lib/supabase/`, `lib/metrics/`, `lib/pdf/`
- Halaman verifikasi publik tidak boleh menampilkan data lain selain yang sudah ada (nama usaha, transaksi, dan data pribadi dilarang tampil).
- `app/api/`, `supabase/migrations/`, `contracts/`, `scripts/`
- `.env*`: jangan dibaca ke komponen, jangan di-commit
