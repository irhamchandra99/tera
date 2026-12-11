# Prompt untuk Claude Code — Frontend Tera

## Cara memakai file ini

Buka Claude Code di folder repo (`Tera-git`), lalu ketik **satu fase per perintah**, misalnya:

> Baca `PROMPT-FRONTEND-TERA.md`, lalu kerjakan **Fase 1** saja. Berhenti setelah selesai dan laporkan.

Setelah satu fase selesai: cek di browser (`npm run dev`), commit, baru lanjut ke fase berikutnya.
Jangan meminta semua fase sekaligus.

---

## Konteks (untuk Claude Code)

Kamu membantu teman frontend (pemula) mempercantik tampilan Tera. Semua fitur sudah jalan dan tampilannya
sengaja polos. Tugasmu **hanya tampilan**: markup komponen, CSS, dan teks. Logika tidak boleh berubah.

Baca dulu, berurutan, sebelum menulis kode apa pun:
1. `CLAUDE.md` — aturan proyek (terutama aturan 11 dan 12).
2. `docs/SERAH-TERIMA-FE.md` — file yang boleh/tidak boleh disentuh dan daftar `data-testid` wajib.
3. `docs/DESIGN.md` — token warna, tipografi, komponen, tata letak, dan **spesifikasi animasi**.
4. `docs/SPEC.md` bagian 9 dan 15 — identitas visual dan isi landing page.

Referensi visual: mockup https://claude.ai/artifact/BXrmBjxNPz4wYwrtkxiRNj (artboard per halaman).

## Aturan kerja (wajib di setiap fase)

- Jelaskan dan laporkan dalam Bahasa Indonesia yang mudah dipahami pemula.
- **Boleh diubah:** `components/**`, `app/globals.css`, CSS module baru di `components/`, `lib/text.ts`
  (menambah kunci teks), `app/layout.tsx` (hanya untuk font), `app/page.tsx` (landing, Fase 6),
  file baru di `components/motion/` dan `components/landing/`, `public/`.
- **Boleh membungkus** dengan elemen tata letak di `app/(app)/layout.tsx`, `app/(auth)/**/page.tsx`,
  `app/onboarding/page.tsx`, `app/v/**/page.tsx`, tapi **jangan mengubah hook, props, logika, atau alur redirect**.
- **Jangan disentuh:** `lib/client/`, `lib/hash/`, `lib/chain/`, `lib/seal/`, `lib/verify/`, `lib/reports/`,
  `lib/supabase/`, `lib/metrics/`, `lib/pdf/`, `app/api/`, `supabase/`, `contracts/`, `scripts/`, `.env*`.
- **Nama props dan semua `data-testid` tetap sama.** Atribut `data-*` yang sudah ada juga tetap.
- **Jangan memasang paket baru** (tanpa Tailwind, library UI, library animasi, pustaka ikon). Proyek ini memakai
  CSS biasa di `app/globals.css`, walau `CLAUDE.md` menyebut Tailwind. Ikon: SVG buatan sendiri.
- Teks antarmuka diambil dari `lib/text.ts` (`T`). Teks baru ditambahkan di sana, bukan ditulis di komponen.
- Jangan menulis klaim "mencegah manipulasi", "anti-korupsi", atau "dijamin benar".
- Peta Leaflet di profil: jangan beri anak React di elemen peta, `.profile-map` tetap punya tinggi tetap,
  atribusi OpenStreetMap tetap terlihat.
- Semua animasi mengikuti `docs/DESIGN.md` bagian 8 dan **mati di `prefers-reduced-motion: reduce`**.
- Tampilan harus nyaman di ponsel (lebar 360px) dan desktop (1440px). Fokus keyboard selalu terlihat.
- Di akhir setiap fase jalankan `npm run typecheck`, `npm run lint`, `npm run test`. Semua harus lolos.
  Lalu tulis ringkasan: file yang diubah, cara mengecek di browser, dan pesan commit yang disarankan.
  **Jangan commit sendiri**; biarkan pengguna yang commit.

---

## Fase 0 — Persiapan (tanpa mengubah kode)

1. Pastikan berada di branch `fe-redesign` (buat dari `main` bila belum ada; beri tahu pengguna perintahnya,
   jangan jalankan perintah git yang menulis tanpa izin).
2. Daftar semua kelas CSS yang sekarang dipakai komponen (cari `className=` di `components/` dan `app/`),
   supaya tidak ada kelas yang hilang saat `globals.css` ditulis ulang. Simpan daftarnya di ringkasan.
3. Pastikan logo ada di `public/tera-logo.png`.

## Fase 1 — Fondasi

1. `app/layout.tsx`: pasang Montserrat lewat `next/font/google` (400/500/600/700, `variable: "--font-sans"`,
   `display: "swap"`), pasang kelasnya di `<html>`. Jangan ubah `metadata` selain menambah ikon bila perlu.
2. Tulis ulang `app/globals.css` dengan susunan bagian berikut (beri komentar judul per bagian):
   token (`:root` dari DESIGN.md bagian 2) → reset & dasar → tipografi → komponen dasar (DESIGN.md bagian 5) →
   tata letak aplikasi → halaman per halaman → grafik → gerak (`@keyframes`, reveal, reduced-motion).
3. **Semua kelas lama tetap ada** (termasuk kelas grafik `.chart-in`, `.chart-out`, `.chart-profit`,
   `.bar-hpp`, `.bep-*`, `.cash-*`, dll. serta `.profile-map`), hanya gayanya diganti ke token baru.
   Warna grafik: pemasukan `--accent`, pengeluaran `--danger`, laba `--primary`.
4. Hasil yang diharapkan: semua halaman sudah memakai font Montserrat, latar `--bg`, input/tombol/kartu baru,
   walau tata letaknya belum berubah.

## Fase 2 — Komponen gerak (dipakai ulang di banyak tempat)

Buat di `components/motion/`:
1. `HeroBackground.tsx` (komponen server): lapisan dasar, 28 kolom kaca, sweep, glow, dan prop `notch?: boolean`,
   persis DESIGN.md bagian 8.1. Nilai kolom dihitung deterministik dari rumus di DESIGN.md (tanpa `Math.random`).
   Semua lapisan `aria-hidden="true"` dan `pointer-events: none`.
2. `PauseWhenHidden.tsx` (klien, kecil): memberi `data-paused` pada elemen hero saat tidak terlihat
   (`IntersectionObserver`) atau saat tab tidak aktif; CSS-nya menjeda semua animasi hero.
3. `Reveal.tsx` (klien): `<RevealRoot>` sesuai DESIGN.md bagian 8.3 — tambah `reveal-ready`, satu observer,
   tandai `is-visible`, lalu berhenti mengamati. Bersihkan observer saat unmount. Sediakan juga helper kecil
   untuk menulis `data-reveal` dan `--i` (mis. fungsi `reveal(kind, i)` yang mengembalikan props).
4. Tambahkan CSS gerak di bagian "gerak" `globals.css` (keyframes `shimmer`, `sweep`, `napas`, `floaty`,
   aturan reveal, aturan pause, reduced-motion).

## Fase 3 — Kerangka aplikasi (sidebar)

1. `components/AppHeader.tsx`: ubah markup menjadi sidebar sesuai DESIGN.md bagian 6 (logo, 4 menu dengan
   ikon SVG, kotak nama usaha + email + Keluar). Pertahankan props dan semua `data-testid`
   (`app-header`, `business-name`, `nav-*`, `logout-button`) serta `aria-current="page"` pada menu aktif.
2. Di ponsel (< 900px): bar atas tipis + tab bar bawah tetap 4 menu. Boleh dua markup (sidebar dan tab bar)
   asalkan setiap `data-testid` hanya muncul **satu kali** di DOM; kalau perlu, tab bar memakai tautan
   yang sama dengan CSS berbeda (satu `<nav>` yang ditata ulang lewat media query), bukan elemen ganda.
3. `app/(app)/layout.tsx`: boleh membungkus `AppHeader` + `<main>` dengan `<div className="app-shell">`.
   Tidak ada perubahan lain di file itu. Konten `<main>` diberi latar `.pat`.

## Fase 4 — Masuk, Daftar, Onboarding

1. `LoginForm.tsx`, `SignupForm.tsx`, `OnboardingForm.tsx`, `OnboardingDone.tsx`: tampilan form baru.
2. Tata letak dua kolom (DESIGN.md bagian 6): panel kiri `HeroBackground` + judul + kartu pratinjau,
   kanan form. Pembungkus tata letak boleh diletakkan di file `page.tsx` masing-masing tanpa mengubah logikanya,
   atau dibuat sebagai komponen baru `components/AuthLayout.tsx`.
3. Panel kiri disembunyikan di ponsel.

## Fase 5 — Halaman aplikasi

Kerjakan berurutan, satu per satu, cocokkan dengan artboard mockup:
1. **Transaksi:** `TransactionForm` (jenis sebagai segmented control, kategori hanya untuk Pengeluaran —
   logika tampil/sembunyi tetap dari props yang ada), `TransactionTable`, `MonthPicker`, `MonthSummary`.
2. **Dasbor:** `AlertList`, `MonthSummary`, `GrowthCards`, `CostCards` (label "Estimasi" wajib tetap),
   `CostCompositionChart`, `CashBalanceChart`, `ChannelTable`, `MonthlyChart`, `BreakEvenChart`, `MonthlyTable`.
3. **Laporan:** `SealPanel` (tombol segel, spinner saat proses), `ReportTable` (status sebagai badge warna + ikon + teks).
4. **Profil usaha:** `ProfileForm` (tiga kartu Data usaha / Lokasi / Kontak, kartu kelengkapan + tombol simpan
   di kolom kanan yang sticky di desktop, toggle profil publik sebagai switch yang tetap memakai input checkbox
   asli supaya aksesibel).
5. **Verifikasi publik:** `VerifyResult`, `PdfCheck`, `PublicProfileCard`. Status besar di atas, warna + ikon + teks.
   Jangan menambah data apa pun ke halaman ini.

## Fase 6 — Landing page dan animasinya

1. Buat komponen di `components/landing/` (mis. `LandingHeader`, `Hero`, `HeroCards`, `Features`, `HowItWorks`,
   `VerifyExamples`, `CheckReport`, `HonestNote`, `FinalCta`, `LandingFooter`) dan susun di `app/page.tsx`
   menggantikan `redirect("/dashboard")`. Isi dan urutan: DESIGN.md bagian 9 (sesuai SPEC 15.3).
   **Beri tahu pengguna bahwa perubahan `app/page.tsx` perlu dikabari ke Irham.**
2. Hero: `HeroBackground notch` + `PauseWhenHidden`, latar **terus beranimasi**. Tiga kartu dengan efek hover
   persis DESIGN.md bagian 8.2 (angkat, garis menyala, kilau sekali, detail kecil per kartu, `floaty` dijeda saat
   hover, `:focus-within` untuk keyboard). Kartu memakai data contoh berlabel "data contoh".
3. Section di bawah hero dibungkus `<RevealRoot>` dan diberi `data-reveal` sesuai tabel DESIGN.md bagian 8.3
   (judul → paragraf → kartu berurutan; garis "Cara kerja" menggambar; contoh verifikasi dari kiri/kanan).
4. `CheckReport` (klien): input ID dokumen, tombol "Periksa", `router.push("/v/" + encodeURIComponent(id.trim()))`;
   kosong → pesan galat di bawah input (teks di `T.landing`).
5. CTA bawah memakai `HeroBackground` tanpa notch (ikut beranimasi).
6. Semua teks landing di `T.landing` pada `lib/text.ts`.

## Fase 7 — Rapikan dan periksa

1. Cek setiap halaman di lebar 360px, 768px, dan 1440px. Tidak ada scroll horizontal.
2. Cek keadaan kosong, loading, dan error di setiap halaman tetap terlihat rapi.
3. Cek keyboard: Tab melewati semua tombol/tautan dengan cincin fokus terlihat, termasuk kartu hero.
4. Cek `prefers-reduced-motion` (DevTools → Rendering → Emulate): latar hero diam, reveal langsung tampil.
5. Cek konsol browser: tidak ada error atau peringatan hydration.
6. Jalankan `npm run typecheck`, `npm run lint`, `npm run test`.
7. Tulis daftar sisa masalah (kalau ada) untuk pengguna.
