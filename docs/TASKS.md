# TASKS Tera (urutan pengerjaan)

Tenggat pengumpulan: **18 Desember 2026, 23.59 WIB** (kirim pagi hari). Kerjakan fase berurutan. Tandai `[x]` hanya setelah kriteria "Selesai jika" terpenuhi dan tes lulus.

## Cara memakai dengan Claude Code
Buka sesi di folder proyek, lalu mulai dengan:
```
Baca CLAUDE.md, docs/SPEC.md, dan docs/TASKS.md. Kita mengerjakan Fase <N>.
Kerjakan tugas pertama yang belum selesai, jelaskan rencananya singkat dulu, lalu implementasikan.
Berikan file lengkap, jalankan tes, dan beri tahu apa yang perlu aku cek manual.
```
Untuk tugas besar, minta rencana dulu sebelum kode. Setelah fase selesai, minta Claude Code memeriksa daftar "Aturan yang tidak boleh dilanggar" di CLAUDE.md terhadap perubahan yang baru dibuat.

## Garis batas
Jika pada **14 Desember** Fase 0 sampai 3 belum mulus, hentikan fase tambahan. Yang dikorbankan lebih dulu: **Fase 5 (suara)**, lalu **Fase 4 (token akses)**. Satu fitur yang rusak saat dicoba juri lebih merugikan daripada satu fitur yang tidak ada.

Jika kontrak belum siap saat endpoint segel dibutuhkan, jalankan dengan `SEAL_MODE=tx-data` agar segel tidak terblokir (hash yang dicatat sama). Beralih ke mode `contract` setelah kontrak ter-deploy dan lulus tes.

---

## Fase 0: Fondasi (6-7 Des)
- [ ] Buat proyek Next.js + TypeScript + Tailwind, rapikan struktur folder sesuai CLAUDE.md, tambahkan `.env.example` dan `.gitignore` (`.env*` terkecuali `.env.example`).
- [ ] Siapkan Supabase: migrasi skema (SPEC bagian 4), trigger penguncian (4.1), RLS (4.2), bucket Storage privat `reports`.
- [ ] Auth: daftar, masuk, keluar; pembuatan `businesses` saat pendaftaran pertama.
- [ ] Modul `lib/hash/` lengkap dengan seluruh tes di SPEC 3.7 (termasuk golden test).
- [x] Inisialisasi Foundry di `contracts/`; tulis `TeraRegistry` sesuai SPEC bagian 14 dan seluruh tes di 14.3 (`forge test` lulus).
- [x] Skrip `script/Deploy.s.sol`, deploy ke Sepolia dengan wallet khusus testnet, catat `TERA_CONTRACT_ADDRESS`, ekspor ABI ke `lib/chain/abi.ts`. Verifikasi kode sumber di Etherscan jika sempat. (Selesai 7 Des: audit skrip, deploy, verifikasi Etherscan, dan smoke test `TERA-SMOKE001`; lihat `docs/DEPLOYMENTS.md`.)
- [ ] Token desain di Tailwind config (warna, font, spasi) dan komponen dasar (tombol, kartu, input, tabel, status).
- [ ] Deploy awal ke Vercel dengan variabel lingkungan.

**Selesai jika:** pengguna bisa mendaftar dan masuk di URL Vercel; `npm run test` lulus untuk `lib/hash/`; RLS menolak usaha lain membaca data (tes); percobaan `insert` ke periode `sealed` ditolak trigger; `forge test` lulus dan kontrak sudah ter-deploy di Sepolia dengan alamat tercatat di `.env.local`.

## Fase 1: Pencatatan inti (8-10 Des)
- [ ] `POST/GET/PATCH/DELETE /api/transactions` dengan validasi `zod`, aturan BR-05 (tanggal) dan penguncian periode.
- [ ] Halaman `/transactions`: form cepat (jenis, item, jumlah, nominal, tanggal), buku kas dengan filter tanggal dan jenis, edit dan hapus pada periode `open`.
- [ ] `GET /api/dashboard` dan halaman `/dashboard`: rekap harian dan bulanan (pemasukan, pengeluaran, laba), grafik, produk terlaris.
- [ ] Pembuatan otomatis baris `periods` saat transaksi pertama pada bulan itu.
- [ ] Skrip seed data demo: akun demo, satu usaha contoh (misal warung kopi), transaksi realistis untuk satu bulan yang sudah berakhir (November 2026) agar bisa disegel sesuai BR-09, dengan hari tanpa transaksi. Sediakan juga data untuk bulan berjalan.
- [ ] Antarmuka responsif di ponsel.
- [ ] Landing page `/` (SPEC bagian 15): hero, cara kerja 3 langkah, kolom cek keaslian dokumen, tombol Masuk/Daftar; desain sendiri tanpa template.
- [ ] Middleware rute: `/`, `/login`, `/v/*`, `/api/verify/*` publik; rute lain dan `/api/*` terlindungi (tetap validasi sesi di tiap route handler). Pengguna yang sudah login dan membuka `/login` diarahkan ke `/dashboard`.

**Selesai jika:** transaksi tercatat dalam < 15 detik; rekap cocok dengan hitungan manual dari data seed; tampilan nyaman di layar ponsel; tidak ada galat konsol.

## Fase 2: Laporan, segel, verifikasi (11-12 Des)
- [ ] `lib/pdf/`: PDF laporan sesuai SPEC 5.1 (ringkasan, total per hari, lampiran, QR, dataHash tercetak).
- [ ] `lib/chain/`: klien viem untuk Sepolia, fungsi kirim hash dan baca/validasi untuk kedua mode (`contract` dan `tx-data`, SPEC 3.5 dan 3.6), dipilih lewat `SEAL_MODE` dan dibaca dari `reports.seal_mode`. Isi saldo wallet testnet sejak awal fase.
- [ ] `POST /api/reports/[period]/seal` sesuai urutan SPEC bagian 5, termasuk penanganan gagal di langkah 7 dan pencegahan segel ganda.
- [ ] Halaman `/reports`: daftar periode, pratinjau, tombol **Segel laporan**, daftar laporan tersegel, unduh PDF tersimpan.
- [ ] Halaman publik `/v/[docId]`: pemeriksaan data, ringkasan, total per hari, tautan Etherscan (SPEC 6.1).
- [ ] Tes integrasi alur segel (klien blockchain di-mock) dan penguncian periode.

**Selesai jika:** satu laporan berhasil disegel end-to-end di Sepolia; PDF terunduh identik dengan yang disimpan (hash file sama); QR membuka halaman verifikasi yang menampilkan "cocok"; mengubah satu angka di database setelah segel membuat pemeriksaan data "tidak cocok"; periode terkunci dan tidak bisa diedit.

## Fase 3: Tambahan keandalan (13-14 Des)
- [ ] **Audit log:** pencatatan di semua aksi pada SPEC 10.1, tampilan riwayat di UI.
- [ ] **Unggah PDF untuk dicek:** komponen klien sesuai SPEC 6.2, hash dihitung di browser, tabel hasil gabungan.
- [ ] **Skor kesiapan modal:** `lib/scoring/` dengan tes, `GET /api/readiness`, kartu di dashboard dengan rincian dan catatan "indikator".
- [ ] Periksa seluruh pesan galat dan keadaan kosong (belum ada transaksi, belum ada laporan).

**Selesai jika:** PDF asli diunggah menghasilkan "cocok"; PDF yang diubah satu karakter menghasilkan "tidak cocok"; setiap perubahan transaksi muncul di audit log dengan nilai sebelum dan sesudah; skor berubah saat data berubah.

## Fase 4: Token akses (15 Des) *(korbankan ke-2 jika terlambat)*
- [ ] `POST /api/share-tokens`, `DELETE /api/share-tokens/[id]`; token acak, hanya hash yang disimpan, masa berlaku 1/7/30 hari.
- [ ] Halaman `/share`: buat token, salin tautan, lihat dan cabut token.
- [ ] `/v/[docId]?t=<token>`: tampilkan rincian transaksi hanya jika token valid.
- [ ] Tes: tanpa token tidak ada rincian; token kedaluwarsa atau dicabut ditolak.

**Selesai jika:** tautan dengan token valid menampilkan rincian; tautan yang sama ditolak setelah dicabut; halaman publik tanpa token tidak pernah menampilkan rincian.

## Fase 5: Input suara (16 Des) *(korbankan pertama jika terlambat)*
- [ ] Tombol suara dengan Web Speech API (`id-ID`), tersembunyi jika tidak didukung.
- [ ] `POST /api/voice/parse` dengan LLM, validasi `zod`, ulang sekali, lalu parser aturan cadangan (SPEC 10.4).
- [ ] Tampilan draf transaksi untuk dikonfirmasi atau dikoreksi.
- [ ] Penanganan batas pemakaian dan galat jaringan dengan pesan ramah.
- [ ] Tes `lib/voice/rule-parser.ts` dengan kalimat contoh ("laku 12 es teh", "beli gula 50 ribu").

**Selesai jika:** kalimat contoh menjadi draf transaksi yang benar dan bisa dikonfirmasi; saat LLM dimatikan atau gagal, parser aturan atau input manual tetap berfungsi tanpa galat mentah.

## Fase 6: Pengerasan, deploy akhir, demo (17 Des)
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
