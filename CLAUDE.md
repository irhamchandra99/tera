# Tera

Web app pembukuan UMKM yang laporannya bisa dibuktikan keasliannya. Pemilik usaha mencatat transaksi, sistem membuat laporan bulanan (PDF), lalu menyegelnya: `dataHash` (dari data) dan `fileHash` (dari file PDF) dicatat di blockchain (Sepolia testnet). Bank/investor memverifikasi lewat QR dan unggah PDF.

Catatan penamaan: nama produk adalah **Tera**. Kata "segel" tetap dipakai sebagai istilah fitur (segel laporan, tersegel). Jangan mengubah nama fungsi kontrak `seal`/`getSeal` maupun event `Sealed`.

Proyek lomba Techcomfest 2027, Web Application, Sub-tema 2 (UMKM). Tenggat pengumpulan karya: 18 Desember 2026, 23.59 WIB. Waktu sempit, jadi utamakan alur inti yang mulus daripada banyak fitur.

## Baca dulu
- `docs/SPEC.md`: spesifikasi teknis (aturan hash, skema data, API, alur). Baca sebelum mengerjakan fitur apa pun yang menyentuh hash, segel, verifikasi, atau database.
- `docs/TASKS.md`: urutan pengerjaan per fase dan kriteria selesai. Kerjakan berurutan, jangan melompat ke fase berikutnya sebelum kriteria fase ini terpenuhi.

## Cara bekerja
- Balas dan jelaskan dalam Bahasa Indonesia. Teks antarmuka juga Bahasa Indonesia. Nama variabel, fungsi, tabel, dan kolom memakai bahasa Inggris.
- Berikan file lengkap saat membuat atau mengganti file, bukan potongan diff. Untuk permintaan perubahan kecil, ubah seminimal mungkin dan jangan merestrukturisasi kode yang tidak diminta.
- Tanya dulu sebelum perubahan besar (mengganti struktur folder, mengganti library, mengubah skema data yang sudah dipakai).
- Satu fitur per commit, pesan commit singkat dan jelas. Jalankan tes sebelum menyatakan fitur selesai.
- Jangan menambah fitur di luar `docs/TASKS.md`. Kalau ada ide tambahan, catat di bagian "Ide tertunda" di `docs/TASKS.md`, jangan dikerjakan.

## Stack
- Next.js (App Router) + TypeScript + Tailwind CSS. Satu repo (monorepo), backend lewat route handler `app/api/**`.
- Supabase: Postgres, Auth, Storage, Row Level Security.
- viem untuk blockchain (Sepolia). Smart contract `TeraRegistry` (Solidity + Foundry) di folder `contracts/`; mode cadangan `tx-data` tersedia jika kontrak terhambat (lihat `docs/SPEC.md` bagian 3.5 dan 14).
- `pdf-lib` untuk PDF, `qrcode` untuk QR, `recharts` untuk grafik, `zod` untuk validasi input, `vitest` untuk tes, `leaflet` untuk peta profil usaha (ubin OpenStreetMap).
- Hash: SHA-256 di mana pun (server dan browser). Jangan mencampur algoritma.
- Deploy: Vercel.

## Aturan yang tidak boleh dilanggar
1. **Hash harus deterministik.** Seluruh perhitungan hash lewat satu modul `lib/hash/` (canonicalize + sha256). Dilarang menghitung hash di tempat lain. Aturan rinci ada di `docs/SPEC.md` bagian 3 (versi aturan 4.0 sejak 8 Des 2026: transaksi kanonis 11 kunci, termasuk `category` yang wajib untuk `out` dan `null` untuk `in`/`prive`). Modul ini wajib punya tes. Vektor beku di `lib/hash/vectors.json` tidak boleh dibuat ulang tanpa persetujuan Irham dan hitung ulang independen (SPEC 11.1).
2. **Blockchain hanya menerima hash.** Jangan pernah mengirim data transaksi, nama usaha, atau data pribadi ke blockchain.
3. **PDF dibuat sekali** saat segel, lalu disimpan di Storage sebelum transaksi blockchain dikirim. `fileHash` dihitung dari byte file yang disimpan itu. Jangan membuat ulang PDF saat verifikasi atau unduh; unduh selalu mengambil file yang tersimpan.
4. **Periode yang sudah disegel terkunci.** Transaksi pada periode itu tidak boleh diubah atau dihapus, baik lewat UI maupun API. Koreksi dibuat sebagai transaksi baru pada periode terbuka.
5. **Waktu pencatatan (`created_at`) diisi server**, tidak pernah diterima dari klien.
6. **Rahasia hanya di server.** `PLATFORM_PRIVATE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, dan `LLM_API_KEY` tidak boleh dipakai di kode klien, tidak boleh diawali `NEXT_PUBLIC_`, dan tidak boleh masuk repositori. Pastikan `.env*` ada di `.gitignore`. Wallet hanya untuk testnet.
7. **Isolasi data per usaha** lewat Row Level Security. Setiap tabel yang berisi data usaha wajib punya policy.
8. **Halaman verifikasi publik hanya menampilkan ringkasan dan total per hari.** Rincian transaksi hanya muncul dengan token akses yang valid.
9. **Setiap perubahan transaksi dan penyegelan masuk `audit_logs`** (tabel hanya ditambah, tidak diubah atau dihapus).
10. **Input manual selalu tersedia.** Fitur suara/LLM tidak boleh menjadi satu-satunya cara mencatat. Jika LLM gagal, tampilkan pesan ramah dan arahkan ke input manual.
11. **Aturan lomba:** tidak memakai template siap pakai (termasuk template dashboard), tidak memakai website builder, aset (ikon, logo, font) milik sendiri atau berlisensi bebas, tidak ada unsur SARA, pornografi, atau promosi.
12. **Jujur dalam teks produk.** Gunakan frasa "terdeteksi jika berubah" atau "tidak berubah sejak disegel". Jangan menulis "mencegah manipulasi" atau "anti-korupsi". Tera tidak menjamin data awal benar.
13. **Kontrak minimal.** `TeraRegistry` hanya menyimpan hash dan waktu. Kepemilikan memakai `Ownable2Step` dari OpenZeppelin v5 (konstruktor menerima `initialOwner`, pergantian owner dua langkah), dan `renounceOwnership` selalu revert (`RenounceDisabled`). Hanya owner yang boleh memanggil `seal`, `docId` yang sudah tercatat tidak boleh ditimpa, dan tidak ada fungsi untuk mengubah atau menghapus seal. Jangan menambah fungsi yang menyimpan data lain. Alamat kontrak yang dibaca verifikasi selalu dari `TERA_CONTRACT_ADDRESS`, bukan dari input pengguna.

## Variabel lingkungan (nama saja, isi di `.env.local`)
```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=      # hanya server
DATABASE_URL=                   # hanya server: migrasi, tes integrasi, dan alur segel (kunci advisory, transaksi DB); wajib juga di Vercel
DATABASE_SSL_CA=                # opsional: sertifikat CA Supabase (isi PEM, atau path file di lokal) agar TLS diverifikasi penuh; bukan rahasia
SEPOLIA_RPC_URL=                # hanya server
PLATFORM_PRIVATE_KEY=           # hanya server, wallet testnet
PLATFORM_ADDRESS=               # alamat publik dari wallet di atas
LLM_API_KEY=                    # hanya server
LLM_MODEL=
APP_BASE_URL=http://localhost:3000
SEAL_MODE=contract              # contract | tx-data (cadangan)
TERA_CONTRACT_ADDRESS=         # alamat kontrak TeraRegistry di Sepolia
ALLOW_SEAL_CURRENT_PERIOD=false # true hanya untuk demo (lihat SPEC BR-09)
SEAL_PENDING_TIMEOUT_MINUTES=30 # batas sebelum segel pending boleh dikirim ulang (SPEC 5.2)
SEAL_RECEIPT_TIMEOUT_SECONDS=60 # lama satu permintaan menunggu receipt sebelum dibiarkan pending
SEAL_GAS_MARGIN_PERCENT=20     # margin di atas estimasi gas node (SPEC 3.5)
DEMO_EMAIL=                     # ditulis oleh npm run db:seed; jangan dikomit
DEMO_PASSWORD=                  # ditulis oleh npm run db:seed; jangan dikomit
```
Sediakan `.env.example` dengan nama variabel tanpa nilai.

## Struktur folder
```
app/
  layout.tsx, globals.css     # layout akar dan SATU file gaya global
  (auth)/login/ signup/       # halaman masuk dan daftar
  onboarding/                 # buat usaha (nama, saldo kas awal) untuk pengguna yang belum punya
  (app)/layout.tsx            # penjaga login + header; memuat usaha milik pengguna
  (app)/dashboard/ transactions/ reports/ profile/  # halaman (share/ menyusul); dashboard/page.tsx server component hanya untuk membaca ALERT_*; profile/ memuat CSS Leaflet
  v/[docId]/                  # halaman verifikasi publik (server component + PdfCheckSection klien)
  api/                        # route handler
components/                   # komponen tampilan "bodoh": hanya props -> tampilan, tanpa panggilan data
lib/
  text.ts                     # semua teks tampilan Bahasa Indonesia
  client/                     # logika frontend: data.ts (Supabase client), hook use-*.ts, format, validasi form (profile-form.ts), seal-api, pdf-check, data-check-api, use-leaflet-map.ts (+ leaflet.d.ts, tipe minimal)
  verify/                     # verifikasi (server): PublicVerifier, read-chain (baca saja, tanpa kunci privat), owner-check, rate-limit, server.ts
lib/
  hash/                       # canonicalize.ts, sha256.ts, chain.ts  (+ *.test.ts)
  chain/                      # config.ts (validasi env), gateway.ts (kirim dan baca seal), abi.ts, testing/anvil.ts
  seal/                       # alur segel SPEC 5: service.ts, rules.ts (BR-09, BR-11), doc-id.ts, store-pg.ts, server.ts (route dan buildSealRuntime)
  pdf/                        # pembuat PDF: monthly.ts (laporan bulanan lengkap), basic.ts (pintu masuk dari SealService, versi dasar untuk tahunan)
  reports/                    # unduh PDF tersimpan untuk pemilik (download.ts + server.ts)
  supabase/                   # klien server dan browser; pg.ts (pool DATABASE_URL dan advisory lock, hanya server)
  metrics/                    # rumus tampilan turunan: laba, saldo kas, saluran, pertumbuhan, peringatan, HPP/BEP estimasi (costs.ts), data grafik (charts.ts) (SPEC 16)
  scoring/                    # skor kesiapan modal
  voice/                      # parsing LLM + parser aturan cadangan
supabase/migrations/          # SQL skema dan RLS (migrasi yang sudah diterapkan tidak diubah; perbaikan lewat migrasi baru)
scripts/                      # db-apply, seed-demo, export-abi, seal-live (tsx)
contracts/                    # Foundry: src/TeraRegistry.sol, test/, script/Deploy.s.sol
docs/                         # SPEC.md, TASKS.md
```

## Batas wilayah frontend
- Teman desain hanya menyentuh `components/` dan `app/globals.css` (boleh menambah CSS modules di `components/`). Teks diubah di `lib/text.ts`.
- Komponen di `components/` tidak boleh memanggil Supabase, `fetch`, atau hook data. Data dan aksi datang lewat props dari halaman di `app/(app)/**` dan `app/(auth)/**`.
- Logika (state, panggilan Supabase/API) hanya di `lib/client/`. Jangan ubah `lib/hash`, `lib/chain`, `lib/seal`, `app/api`, `supabase/migrations`, `contracts/` untuk keperluan tampilan.
- Kode browser hanya boleh memakai `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Penulisan transaksi lewat Supabase client dengan sesi pengguna (RLS), tanpa `created_at` dan `source` dari form; ID usaha dibaca dari database, bukan dari input.
- Pertahankan atribut `data-testid` saat menata ulang.
- Halaman publik `/v/[docId]` hanya boleh menampilkan field dari `PUBLIC_KEYS` (`lib/verify/service.ts`); tidak ada transaksi atau data pribadi. Nama usaha dan profil hanya muncul bila pemilik menyalakan `public_profile`, terbatas pada `PUBLIC_PROFILE_KEYS`, berlabel "Diisi oleh pemilik usaha, tidak ikut disegel"; NIB, alamat lengkap, dan koordinat tidak pernah tampil. Verifikasi tidak memuat `PLATFORM_PRIVATE_KEY`.
- Peta memakai `leaflet` saja (tanpa react-leaflet), dimuat di browser lewat dynamic import di `useEffect`; atribusi OpenStreetMap wajib tampil. Form profil harus tetap bisa disimpan bila peta gagal.

## Perintah
```
npm install
npm run dev        # pengembangan
npm run test       # vitest (unit, tanpa database; tes segel memakai anvil lokal bila Foundry terpasang)
npm run test:db    # tes integrasi ke database proyek (butuh .env.local dan migrasi)
npm run db:apply   # terapkan supabase/migrations berurutan (aman diulang)
npm run db:status  # daftar migrasi yang sudah dan belum diterapkan
npm run db:seed    # akun demo + data contoh 12 bulan + profil usaha demo (--dry-run untuk melihat angka saja)
npm run seal:live  # segel NYATA satu laporan demo (2026-01) di Sepolia; hanya dijalankan manual oleh Irham, minta ketik SEGEL
npm run lint
npm run build
# di folder contracts/
forge build
forge test
```
Pengembangan di Windows 11 (PowerShell, VS Code). Pakai skrip npm lintas platform; hindari sintaks khusus bash (`&&` berantai, `export VAR=`) di skrip. Jika perlu variabel lingkungan di skrip, pakai `cross-env`.

## Definisi selesai (per fitur)
- Berfungsi di lokal dan di deployment Vercel.
- Tes terkait lulus; untuk hash/segel/verifikasi, tes wajib ada.
- Tidak ada galat konsol pada alur utama; ada pesan galat ramah untuk kegagalan.
- Tampilan konsisten dengan identitas visual (lihat `docs/SPEC.md` bagian 9) dan responsif di ponsel.
- Aturan "tidak boleh dilanggar" di atas tidak dilanggar.
