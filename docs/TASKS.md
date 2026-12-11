# TASKS Tera (urutan pengerjaan)

Tenggat pengumpulan: **18 Desember 2026, 23.59 WIB** (kirim pagi hari). Kerjakan fase berurutan. Tandai `[x]` hanya setelah kriteria "Selesai jika" terpenuhi dan tes lulus.

## Cara memakai dengan Claude Code
Buka sesi di folder proyek, lalu mulai dengan:
```
Baca CLAUDE.md, docs/SPEC.md, dan docs/TASKS.md. Kita mengerjakan <Fondasi | Tahap N | Tambahan | Fase 6 | Fase 7>.
Kerjakan tugas pertama yang belum selesai, jelaskan rencananya singkat dulu, lalu implementasikan.
Berikan file lengkap, jalankan tes, dan beri tahu apa yang perlu aku cek manual.
```
Untuk tugas besar, minta rencana dulu sebelum kode. Setelah fase selesai, minta Claude Code memeriksa daftar "Aturan yang tidak boleh dilanggar" di CLAUDE.md terhadap perubahan yang baru dibuat.

## Garis batas
Inti (Fondasi dan Tahap 1 sampai 7) harus mulus paling lambat **13 Desember**. Jika belum, hentikan semua tambahan dan perbaiki inti dulu. Tambahan dikerjakan 14-15 Des. **Fitur dibekukan pada akhir 15 Des.** 16 Des pagi hanya untuk fitur kecil (teks, tampilan, keadaan kosong). Mulai 16 Des siang sampai 17 Des hanya pengujian, perbaikan bug, dan rekaman video demo (Fase 6). Jika terlambat, yang dikorbankan lebih dulu, berurutan: **suara**, **token akses**, **skor kesiapan modal**, **peringatan**, **ringkasan per saluran**. **Laporan tahunan** dan **pertumbuhan** dipertahankan paling akhir. Satu fitur yang rusak saat dicoba juri lebih merugikan daripada satu fitur yang tidak ada.

Jika kontrak belum siap saat endpoint segel dibutuhkan, jalankan dengan `SEAL_MODE=tx-data` agar segel tidak terblokir (hash yang dicatat sama). Beralih ke mode `contract` setelah kontrak ter-deploy dan lulus tes.

Pencatatan `audit_logs` untuk perubahan transaksi dan penyegelan termasuk inti (CLAUDE.md aturan 9). Yang menjadi tambahan hanya tampilan riwayatnya.

---

## Fondasi (7-8 Des)
- [ ] Buat proyek Next.js + TypeScript + Tailwind, rapikan struktur folder sesuai CLAUDE.md, tambahkan `.env.example` dan `.gitignore` (`.env*` terkecuali `.env.example`).
- [x] Auth: daftar, masuk, keluar; pembuatan `businesses` saat pendaftaran pertama. (7 Des: `/signup`, lalu `/onboarding` membuat usaha dengan nama dan saldo kas awal. Proyek Supabase mewajibkan konfirmasi email (`mailer_autoconfirm = false`), jadi setelah daftar pengguna mengonfirmasi email lalu masuk; pesan galat tidak membedakan email terdaftar.)
- [x] Inisialisasi Foundry di `contracts/`; tulis `TeraRegistry` sesuai SPEC bagian 14 dan seluruh tes di 14.3 (`forge test` lulus).
- [x] Skrip `script/Deploy.s.sol`, deploy ke Sepolia dengan wallet khusus testnet, catat `TERA_CONTRACT_ADDRESS`, ekspor ABI ke `lib/chain/abi.ts`. Verifikasi kode sumber di Etherscan jika sempat. (Selesai 7 Des: audit skrip, deploy, verifikasi Etherscan, dan smoke test `TERA-SMOKE001`; lihat `docs/DEPLOYMENTS.md`.)
- [ ] Token desain di Tailwind config (warna, font, spasi) dan komponen dasar (tombol, kartu, input, tabel, status).
- [x] Deploy awal ke Vercel dengan variabel lingkungan. (8 Des: ter-deploy di `tera-lilac.vercel.app`, variabel lingkungan produksi sudah diisi.)

**Selesai jika:** pengguna bisa mendaftar dan masuk di URL Vercel; `forge test` lulus dan kontrak sudah ter-deploy di Sepolia dengan alamat tercatat di `.env.local`.

## Tahap 1: Modul hash dan data kanonis (8 Des)
- [ ] Modul `lib/hash/` lengkap dengan seluruh tes di SPEC 3.7 (termasuk golden test).
- [ ] `canonicalJson`, normalisasi teks, dan transaksi kanonis sesuai SPEC 3.0 (jenis `prive`, `channel`, `created_at` UTC milidetik, `note`, `source`), hash harian berantai (3.2), `dataHash` bulanan (3.3), `dataHash` tahunan (3.8), dan konversi `bytes32`.
- [ ] Vektor uji V1 sampai V12 (termasuk bolak-balik `created_at` Postgres ke string kanonis dan bentuk `UNTIL`), tes negatif, dan tes perubahan satu karakter (SPEC 11.1). Hash yang diharapkan dihitung, diperiksa manual, lalu dibekukan.

**Selesai jika:** `npm run test` lulus untuk `lib/hash/`; string kanonis V1 sama persis dengan contoh di SPEC 3.0; setiap perubahan satu karakter di 11.1 mengubah hash.

## Tahap 1b: Aturan hash 4.0, kategori pengeluaran (8 Des) — langkah B1
- [x] SPEC naik ke versi 4.0: `category` (`hpp` | `biaya_tetap` | `biaya_lain`) wajib untuk `out` dan `null` untuk `in`/`prive`, ikut di-hash; transaksi kanonis 11 kunci (SPEC 3.0). `canonicalTransaction` menolak kombinasi salah dengan `HashInputError`.
- [x] Vektor V1 sampai V12 dibekukan ulang 8 Des 2026 setelah dihitung ulang secara independen (Python `hashlib`, tanpa `lib/hash`); vektor baru V13 (out per kategori), V14 (in/prive dengan `null`), V15 (penolakan).
- [x] Migrasi `0009`: kolom `transactions.category`, cek nilai, dan aturan jenis-kategori `NOT VALID` (baris lama dibiarkan). Diterapkan ke database proyek 8 Des 2026.
- [x] Segel menolak periode yang masih berisi pengeluaran tanpa kategori (`SEAL_UNCATEGORIZED`); laporan tahunan menolak bulan tersegel dengan aturan lama (`ANNUAL_DATA_MISMATCH`).
- [x] Rumus turunan HPP, laba kotor, biaya tetap, biaya lain, rasio biaya variabel, dan BEP (estimasi) di `lib/metrics/costs.ts` (SPEC 16.6), dengan tes kasus tepi.
- [x] Form transaksi: pilihan kategori wajib untuk Pengeluaran; daftar transaksi menampilkan kategori.
- [x] Seed contoh memberi kategori pada setiap pengeluaran (hpp 71 baris, biaya tetap 23, biaya lain 14 untuk data sampai 8 Des).
- [x] **Reset akun demo** (8 Des, disetujui Irham, opsi akun baru): `npm run db:seed -- --new-account` membuat akun dan usaha demo baru dengan 12 bulan data berkategori; kredensial baru ditulis ke `.env.local` oleh skrip. Akun lama (dengan `TERA-4LQTAX4Z`) tidak disentuh. Segel demo final dibuat di akun baru dengan `APP_BASE_URL` produksi (Fase 6).
- [x] "Periksa data" untuk laporan aturan 3.0 menjawab `legacy-rules` dengan pesan jelas, bukan galat 500 (SPEC 6.1 langkah 7), dengan tes.
- [x] Skrip hitung ulang independen vektor: `scripts/independent-vectors.py`.
- [x] Langkah B2 (8 Des): dasbor menampilkan kartu Omzet, HPP, Laba kotor, Biaya tetap, Biaya lain, Laba bersih, dan BEP (berlabel Estimasi) dengan posisi omzet terhadap BEP, alasan bila BEP tidak ada, dan peringatan pengeluaran belum dikategorikan; tiga grafik SVG baru dengan tabel angka (komposisi pengeluaran, grafik BEP, saldo kas akhir 12 bulan; fungsi murni di `lib/metrics/charts.ts`). PDF bulanan: bagian "Analisis biaya (estimasi)" dan kolom Kategori, dari baris yang sama dengan yang di-hash. `npm run pdf:preview` memakai data berkategori.

**Selesai jika:** `npm run test` dan `npm run test:db` lulus; vektor baru sama dengan hitungan independen; menyegel bulan yang berisi pengeluaran tanpa kategori ditolak dengan pesan jelas.

## Tahap 1c: Profil usaha dan peta (11 Des) — langkah B3
- [x] Migrasi `0010`: kolom profil nullable di `businesses` (`business_type`, `description`, `founded_year`, `address`, `city`, `province`, `latitude`/`longitude` berpasangan, `phone`, `public_email`, `instagram`, `website` https, `employee_count`, `nib`, `public_profile` bawaan `false`) dengan cek ASCII. Diterapkan ke database proyek 11 Des 2026 (`npm run db:apply`). RLS tidak diubah: kebijakan `businesses_update` yang ada sudah membatasi ke pemilik (diuji).
- [x] Halaman `/profile` (tautan "Profil usaha" di header): form dengan validasi klien (`lib/client/profile-form.ts`, dites) dan database, peta Leaflet (hanya dependency `leaflet`, dimuat lewat dynamic import di `useEffect`, atribusi OpenStreetMap), klik peta memasang penanda, "Gunakan lokasi saya" dengan pesan bila izin ditolak, form tetap bisa disimpan bila peta gagal, penunjuk kelengkapan, toggle profil publik (bawaan mati).
- [x] Onboarding tetap nama dan saldo kas awal; setelah selesai tampil ajakan "Lengkapi profil usaha".
- [x] PDF bulanan: blok "Profil usaha" (nama, jenis, alamat, kota, kontak; tanpa koordinat dan NIB) dari data usaha saat segel. Urutan dataHash, PDF, fileHash dan `lib/hash` tidak berubah; vektor V1 sampai V15 tetap lulus.
- [x] `/v/[docId]`: bagian "Profil usaha" hanya bila `public_profile = true`, berlabel "Diisi oleh pemilik usaha, tidak ikut disegel"; tanpa NIB, alamat lengkap, dan koordinat (peta tingkat kota). Tes kebocoran untuk toggle mati dan hidup.
- [x] Seed: usaha demo mendapat profil lengkap (`scripts/demo-profile.mjs`, Yogyakarta, `public_profile` true). Perlu `npm run db:seed` sekali agar akun demo yang ada ikut terisi.

**Selesai jika:** `npm run typecheck`, `lint`, `test`, `test:db`, dan `build` lulus; pengguna lain tidak bisa mengubah profil; halaman publik tanpa profil saat toggle mati.

## Tahap 2: Database (8-9 Des)
- [x] Siapkan Supabase: migrasi skema (SPEC bagian 4), trigger penguncian (4.1), RLS (4.2), bucket Storage privat `reports`.
- [x] Skema mengikuti perluasan SPEC 4: `type` `prive`, `channel`, `source` `sample`, `created_at timestamptz(3)`, batas `amount`, `businesses.opening_cash`, `reports.kind` dengan cek format `period`, dan aksi audit `year_seal`.
- [x] Trigger: tolak `source = 'sample'` selain dari service role (4.1, BR-12).
- [x] Tes database: RLS menolak usaha lain, `insert` ke periode `sealed` ditolak, `source = 'sample'` dari klien ditolak.

**Selesai jika:** RLS menolak usaha lain membaca data (tes); percobaan `insert` ke periode `sealed` ditolak trigger; `sample` dari klien ditolak.

## Tahap 3: Segel backend (9-10 Des) — SELESAI (Tahap 3 dan 3b)
- [x] `lib/chain/`: klien viem untuk Sepolia, fungsi kirim hash dan baca/validasi untuk kedua mode (`contract` dan `tx-data`, SPEC 3.5 dan 3.6), dipilih lewat `SEAL_MODE` dan dibaca dari `reports.seal_mode`. Isi saldo wallet testnet sejak awal fase. (7 Des: env divalidasi saat start lewat `instrumentation.ts`, chain id selain 11155111 ditolak; saldo wallet belum dicek.)
- [x] Gas dari estimasi node ditambah `SEAL_GAS_MARGIN_PERCENT` dan aturan nonce MVP (SPEC 3.5); generator `docId` kriptografis. (Pengiriman juga diserialkan dengan `pg_advisory_xact_lock`.)
- [x] `POST /api/reports/[period]/seal` sesuai urutan SPEC bagian 5, termasuk penanganan gagal di langkah 9 dan pencegahan segel ganda. PDF dibuat dan disimpan sebelum transaksi dikirim (memakai pembuat PDF dasar; isi lengkap di Tahap 6).
- [x] Rekonsiliasi `pending` (SPEC 5.2) dan `audit_logs` `period_seal`.
- [x] Tes integrasi alur segel (klien blockchain di-mock) dan penguncian periode. (Unit dengan transport tiruan; integrasi dengan anvil lokal di `npm run test`; store Postgres + anvil di `npm run test:db`.)
- [x] Penyempurnaan 7 Des (Tahap 3b): baris `pending` dibuat sebelum kirim di bawah kunci periode (migrasi `0007`, `0008`), verifikasi data tidak berubah sebelum kirim, tes penulisan bersamaan tanpa catatan on-chain yatim, tes auth Bearer (token palsu, kedaluwarsa, sesi keluar, pengguna lain), `DATABASE_SSL_CA` berupa isi PEM atau path, skrip `npm run seal:live`.
- [x] Satu segel nyata di Sepolia lewat `npm run seal:live` (dijalankan manual oleh Irham).

**Bukti segel nyata pertama di Sepolia:**
- docId: `TERA-4LQTAX4Z`
- Tx: `0xf52aeb9ed3b5811424befd4514f2f51780d869a1e9aab0a33ee6d096cd47d957` (https://sepolia.etherscan.io/tx/0xf52aeb9ed3b5811424befd4514f2f51780d869a1e9aab0a33ee6d096cd47d957)
- `getSeal("TERA-4LQTAX4Z")` lewat `cast call` ke `TeraRegistry` mengembalikan `dataHash` dan `fileHash` yang sama persis dengan yang tersimpan di baris `reports`.
- Catatan: ini **segel percobaan**. URL verifikasi yang tercetak di PDF dan QR masih `localhost` (`APP_BASE_URL` lokal), sehingga PDF ini tidak dipakai untuk demo. docId `TERA-4LQTAX4Z` tetap tercatat permanen di kontrak. **Akun demo harus di-reset sebelum demo final** (data dan laporan disegel ulang dengan `APP_BASE_URL` produksi).

**Selesai jika:** semua skenario integrasi di SPEC 11 lulus dengan klien blockchain di-mock; satu segel nyata berhasil di Sepolia.

## Tahap 4: Pencatatan (10-11 Des)
- [ ] `POST/GET/PATCH/DELETE /api/transactions` dengan validasi `zod`, aturan BR-05 (tanggal) dan penguncian periode.
- [x] Jenis `in`/`out`/`prive`, `channel` wajib (bawaan `cash`), normalisasi teks saat simpan (SPEC 3.0), `source = 'sample'` ditolak, dan `audit_logs` untuk `trx_create`, `trx_update`, `trx_delete`, `trx_confirm`. (7 Des: lewat Supabase client dengan sesi pengguna + RLS + trigger; normalisasi dan validasi di `lib/client/transaction-form.ts`; audit oleh trigger.)
- [x] Halaman `/transactions`: form cepat (jenis, item, jumlah, nominal, tanggal), buku kas dengan filter tanggal dan jenis, edit dan hapus pada periode `open`. (7 Des, tampilan polos: pemilih bulan, ringkasan bulan dengan saldo kas, baris terkunci untuk bulan tersegel/pending; filter jenis belum ada.)
- [ ] Isian saldo kas awal (`businesses.opening_cash`) di pengaturan usaha. (7 Des: sudah diisi saat onboarding; halaman pengaturan untuk mengubahnya belum.)
- [x] Pembuatan otomatis baris `periods` saat transaksi pertama pada bulan itu. (7 Des: `ensurePeriod` di `lib/client/data.ts`, juga untuk bulan berjalan saat usaha dibuat.)
- [ ] Skrip seed data contoh 12 bulan sesuai SPEC 17 (Januari sampai Desember 2026, `source = 'sample'`, semua jenis dan saluran, koreksi, lonjakan pengeluaran, kas menipis).
- [ ] Antarmuka responsif di ponsel.
- [ ] Landing page `/` (SPEC bagian 15): hero, cara kerja 3 langkah, kolom cek keaslian dokumen, tombol Masuk/Daftar; desain sendiri tanpa template.
- [ ] Middleware rute (catatan 7 Des: sementara penjaga login di sisi klien, `app/(app)/layout.tsx`; sesi Supabase disimpan di browser, bukan cookie, jadi `proxy.ts` belum bisa membacanya): `/`, `/login`, `/v/*`, `/api/verify/*` publik; rute lain dan `/api/*` terlindungi (tetap validasi sesi di tiap route handler). Pengguna yang sudah login dan membuka `/login` diarahkan ke `/dashboard`.

**Frontend polos (7 Des, Tahap 4a):**
- [x] Login/keluar email + kata sandi (pesan galat tidak membocorkan apakah email terdaftar); halaman lain butuh login.
- [x] Halaman `/transactions`: catat, ubah, hapus, daftar per bulan, ringkasan (SPEC 16.1, 16.2), pesan galat trigger dalam bahasa sederhana.
- [x] Halaman `/reports`: daftar laporan (status, docId, tautan Etherscan), tombol segel bulan terpilih (Bearer token sesi), "Periksa status" dan "Kirim ulang" untuk laporan pending.
- [x] Struktur siap dipercantik: komponen tampilan di `components/`, logika di `lib/client/`, teks di `lib/text.ts`, gaya di `app/globals.css`, `data-testid` di elemen penting (lihat `docs/SERAH-TERIMA-FE.md`).
- [ ] Belum: `POST/GET/PATCH/DELETE /api/transactions`, isian saldo kas awal, baris `periods` otomatis, landing page, middleware/proxy, filter jenis, tampilan rapi dan responsif.

**Selesai jika:** transaksi tercatat dalam < 15 detik; prive tersimpan dan tidak masuk pengeluaran; setiap perubahan transaksi tercatat di `audit_logs`; tampilan nyaman di layar ponsel; tidak ada galat konsol.

## Tahap 5: Dashboard (11 Des)
- [x] Halaman `/dashboard`: rekap bulanan (pemasukan, pengeluaran, prive, laba bersih, saldo kas), grafik 12 bulan (SVG buatan sendiri + tabel angka). (7 Des: dihitung di browser dari data milik pengguna lewat RLS, tanpa `GET /api/dashboard`; rekap harian dan produk terlaris belum.)
- [x] Laba bersih dan saldo kas sesuai SPEC 16.1 dan 16.2, dengan tes unit rumus.
- [x] Label "Data contoh" saat data memuat transaksi `sample` (SPEC 17). (Di ringkasan bulan.)

**Selesai jika:** rekap, laba bersih, dan saldo kas cocok dengan hitungan manual dari data seed.

## Tahap 6: Laporan bulanan PDF (12 Des)
- [x] `lib/pdf/`: PDF laporan sesuai SPEC 5.1 (ringkasan, total per hari, lampiran, QR, dataHash tercetak). (7 Des: `lib/pdf/monthly.ts`, A4 beberapa halaman, header dan nomor halaman di tiap halaman, tabel pindah halaman otomatis, teks panjang dibungkus, font standar pdf-lib; blok bukti memuat dataHash, URL verifikasi, QR, jaringan, alamat kontrak. Dipanggil lewat `buildBasicReportPdf` dengan field `details` dari `SealService`; laporan tahunan masih PDF dasar.)
- [x] Isi tambahan 5.1: prive, saldo kas awal dan akhir, label "DATA CONTOH" bila ada transaksi `sample`, dan "Periode sampai tanggal ..." bila `covered_until` terisi (segel lewat `ALLOW_SEAL_CURRENT_PERIOD`). (Belum: pertumbuhan dibanding bulan sebelumnya di PDF.)
- [x] Halaman `/reports`: daftar periode, pratinjau, tombol **Segel laporan**, daftar laporan tersegel, unduh PDF tersimpan. (7 Des: "Unduh PDF" lewat `GET /api/reports/[period]/pdf`, hanya pemilik dan hanya laporan sealed, jawaban 404 seragam; pratinjau belum.)

**Selesai jika:** satu laporan berhasil disegel end-to-end di Sepolia; PDF terunduh identik dengan yang disimpan (hash file sama); periode terkunci dan tidak bisa diedit.

## Tahap 7: Verifikasi publik (13 Des)
- [x] Halaman publik `/v/[docId]`: tautan Etherscan dan pencocokan hash database dengan blockchain (7 Des, cakupan dipersempit atas permintaan Irham: hanya docId, jenis, periode, status, waktu segel, dataHash, fileHash, tx_hash, alamat kontrak; tanpa nama usaha, ringkasan, dan total per hari). Status: cocok, TIDAK cocok, belum selesai disegel, tidak ditemukan (seragam untuk format salah dan docId tidak ada), dan "belum bisa diperiksa" bila blockchain tidak terjangkau. `GET /api/verify/[docId]` dengan batas laju per IP dan cache baca blockchain 60 detik.
- [ ] Ringkasan menampilkan prive dan laba bersih; label "Data contoh"; saldo kas tidak ditampilkan (SPEC 6.1 langkah 4). (Belum: di luar cakupan 7 Des.)
- [x] **Unggah PDF untuk dicek (13 Des, inti):** komponen klien sesuai SPEC 6.2, hash dihitung di browser, tabel hasil gabungan. (7 Des: hash di browser dibandingkan dengan fileHash on-chain; tabel gabungan data x file belum, karena pemeriksaan data publik belum ada.)
- [x] Cek data untuk pemilik: tombol "Periksa data" di `/reports` memanggil `GET /api/reports/[period]/verify-data` (hitung ulang dataHash dari database, bandingkan dengan blockchain). Bulanan saja; tahunan belum.

**Selesai jika:** QR membuka halaman verifikasi yang menampilkan "cocok"; mengubah satu angka di database setelah segel membuat pemeriksaan data "tidak cocok"; PDF asli diunggah menghasilkan "cocok"; PDF yang diubah satu karakter menghasilkan "tidak cocok".

**Garis batas 13 Des:** Fondasi dan Tahap 1 sampai 7 harus mulus sebelum mengerjakan tambahan.

## Tambahan (14-15 Des, fitur dibekukan akhir 15 Des)
- [x] **Pertumbuhan bulan ke bulan (14 Des):** (7 Des: di dasbor, `lib/metrics/growth.ts`; belum di PDF bulanan.) grafik 12 bulan dan angka selisih serta persen untuk pemasukan, pengeluaran, dan laba bersih; "belum ada pembanding" untuk bulan pertama dan pembanding 0 (SPEC 16.4), dengan tes; ikut di PDF bulanan (5.1).
- [ ] **Laporan tahunan (15 Des):** `POST /api/reports/annual/[year]/seal` (SPEC 5.3), aturan BR-11 dengan pesan jelas, `dataHash` tahunan (3.8) termasuk `covered_until`, PDF tahunan (5.4), verifikasi `/v/[docId]` untuk `kind = 'annual'`, dan tes integrasi (`ANNUAL_NOT_READY`, `ANNUAL_DATA_MISMATCH`, sukses). (7 Des, dikerjakan bersama Tahap 3: route, BR-11, `dataHash` tahunan, `year_seal`, dan tes integrasi sudah ada; tersisa PDF tahunan lengkap 5.4 dan verifikasi.)
- [x] **Ringkasan per saluran (14 Des):** (7 Des: di dasbor, `lib/metrics/series.ts`; belum di PDF.) tunai/QRIS/transfer di dashboard dan PDF (SPEC 16.3), dengan tes invarian jumlah.
- [x] **Peringatan kas menipis dan pengeluaran melonjak (14 Des):** (7 Des: `lib/metrics/alerts.ts`, ambang dari `ALERT_*` dibaca server component `app/(app)/dashboard/page.tsx`.) aturan SPEC 16.5 dengan ambang dari env (`ALERT_CASH_LOW_DAYS`, `ALERT_SPEND_SPIKE_PERCENT`, `ALERT_SPEND_SPIKE_MIN_RUPIAH`), dengan tes di sekitar ambang.
- [ ] **Audit log (14 Des):** pencatatan di semua aksi pada SPEC 10.1, tampilan riwayat di UI.
- [ ] **Skor kesiapan modal (15 Des):** `lib/scoring/` dengan tes, `GET /api/readiness`, kartu di dashboard dengan rincian dan catatan "indikator".
- [ ] Periksa seluruh pesan galat dan keadaan kosong (belum ada transaksi, belum ada laporan). (16 Des pagi, fitur kecil saja)

**Selesai jika:** setiap perubahan transaksi muncul di audit log dengan nilai sebelum dan sesudah; skor berubah saat data berubah; laporan tahunan ditolak dengan pesan jelas bila ada bulan bertransaksi yang belum disegel.

## Token akses (15 Des) *(korbankan ke-2 jika terlambat)*
- [ ] `POST /api/share-tokens`, `DELETE /api/share-tokens/[id]`; token acak, hanya hash yang disimpan, masa berlaku 1/7/30 hari.
- [ ] Halaman `/share`: buat token, salin tautan, lihat dan cabut token.
- [ ] `/v/[docId]?t=<token>`: tampilkan rincian transaksi hanya jika token valid.
- [ ] Tes: tanpa token tidak ada rincian; token kedaluwarsa atau dicabut ditolak.

**Selesai jika:** tautan dengan token valid menampilkan rincian; tautan yang sama ditolak setelah dicabut; halaman publik tanpa token tidak pernah menampilkan rincian.

## Input suara (15 Des) *(korbankan pertama jika terlambat)*
- [ ] Tombol suara dengan Web Speech API (`id-ID`), tersembunyi jika tidak didukung.
- [ ] `POST /api/voice/parse` dengan LLM, validasi `zod`, ulang sekali, lalu parser aturan cadangan (SPEC 10.4).
- [ ] Tampilan draf transaksi untuk dikonfirmasi atau dikoreksi.
- [ ] Penanganan batas pemakaian dan galat jaringan dengan pesan ramah.
- [ ] Tes `lib/voice/rule-parser.ts` dengan kalimat contoh ("laku 12 es teh", "beli gula 50 ribu").

**Selesai jika:** kalimat contoh menjadi draf transaksi yang benar dan bisa dikonfirmasi; saat LLM dimatikan atau gagal, parser aturan atau input manual tetap berfungsi tanpa galat mentah.

## Fase 6: Pengujian, pengerasan, deploy akhir, demo (16 Des siang - 17 Des)
- [ ] Jalankan daftar tes manual SPEC bagian 11 di URL Vercel produksi.
- [ ] Periksa keamanan: tidak ada rahasia di repositori atau kode klien (cari `PRIVATE_KEY`, `SERVICE_ROLE`, `LLM_API_KEY` di repo dan bundel), RLS aktif di semua tabel.
- [ ] Periksa kecepatan muat dan responsivitas; perbaiki bug.
- [ ] Pastikan `SEAL_MODE` dan `TERA_CONTRACT_ADDRESS` di produksi benar, dan satu segel contoh terlihat rapi di Sepolia Etherscan.
- [ ] Siapkan akun demo untuk juri dan satu laporan yang sudah disegel (data contoh saja).
- [ ] Siapkan README (cara menjalankan, ringkasan fitur, tautan demo) dan pastikan repositori monorepo.
- [ ] Rekam video demo (2-3 menit): masalah, catat, segel, verifikasi "cocok", ubah satu angka atau PDF, verifikasi "tidak cocok". Atur akses Drive ke "viewer".

**Selesai jika:** alur utama berjalan di produksi tanpa galat; video demo jelas dan runtut; repositori bersih dari rahasia.

## Fase 7: Pengumpulan (18 Des, pagi)
- [ ] Pastikan tiga tautan dapat diakses publik: web ter-hosting, repositori GitHub, video demo di Drive (viewer).
- [ ] Kirim lewat website Techcomfest paling lambat pagi hari; jangan menunggu malam.

---

## Ide tertunda (jangan dikerjakan sebelum 18 Des)
- Segel harian otomatis, dibatch satu transaksi per hari untuk semua usaha.
- Cek berkala otomatis dan peringatan ketidakcocokan di dashboard.
- Merkle tree untuk bukti per usaha.
- Alat verifikasi terbuka yang berjalan tanpa bergantung pada platform.
- Integrasi kasir atau bank lewat API resmi.
