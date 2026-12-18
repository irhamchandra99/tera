# Tera

**Pembukuan UMKM yang tidak bisa diubah diam-diam, supaya laporannya dipercaya mitra, pemberi modal, dan bank.**

Tera adalah aplikasi web pembukuan untuk UMKM. Pemilik usaha mencatat transaksi dan langsung melihat kondisi usahanya (laba bersih, kas, prive, HPP, titik impas). Di akhir bulan, laporan dapat **disegel**: sidik jari laporan dicatat di blockchain, sehingga siapa pun yang menerima laporan dapat memeriksa bahwa isinya tidak berubah sejak disegel.

Dibuat untuk **Techcomfest 2027, Web Application**, sub-tema *Ekonomi & Pemberdayaan Digital (UMKM/Ekonomi Kreatif)*, selaras dengan SDG 8.

## Tautan

| | |
|---|---|
| Aplikasi | https://heytera.vercel.app |
| Kode sumber | https://github.com/irhamchandra99/tera |
| Kontrak di Sepolia | [`0xc29B65A9d5a1a75b5Fe8bB01e23Eb85242b2B92C`](https://sepolia.etherscan.io/address/0xc29B65A9d5a1a75b5Fe8bB01e23Eb85242b2B92C) |

## Mencoba aplikasi (untuk juri)

Gunakan akun demo berikut. Isinya **data contoh** (Kedai & Kriya Senja), bukan data usaha nyata.

| | |
|---|---|
| Alamat web | https://heytera.vercel.app |
| Email | `tera@example.com` |
| Kata sandi | `Tera123!!` |

Akun ini hanya untuk demo. Mohon tidak memasukkan data pribadi atau data usaha nyata.

Urutan yang disarankan:

1. Masuk dengan akun demo, lalu buka **Dasbor** untuk melihat ringkasan keuangan.
2. Buka **Transaksi**, lalu tambah atau lihat catatan pemasukan, pengeluaran, dan prive.
3. Buka **Laporan**, pilih bulan, lalu lihat daftar laporan yang sudah **Tersegel**.
4. Klik **Unduh PDF** untuk mendapatkan laporan resmi (memuat ID dokumen dan kode QR).
5. Klik **Periksa data** untuk membandingkan data saat ini dengan yang disegel di blockchain.
6. Klik **Buka verifikasi** untuk melihat halaman publik yang dilihat penerima laporan. Halaman ini juga dapat dibuka tanpa login.
7. Klik **Lihat di blockchain** untuk melihat transaksinya di Etherscan (jaringan uji Sepolia).

Contoh halaman verifikasi publik (tanpa login):

- https://heytera.vercel.app/v/TERA-H7Y5B1GR (November 2026)
- https://heytera.vercel.app/v/TERA-CWADTPND (Maret 2026)
- https://heytera.vercel.app/v/TERA-1ERYXMMK (Februari 2026)

Di halaman verifikasi, bagian **Cek file PDF** dapat dipakai untuk mengunggah PDF laporan. File diperiksa di perangkat pengguna dan tidak diunggah ke server. Hanya PDF digital asli dari Tera yang cocok. Hasil cetak atau PDF yang disimpan ulang akan berbeda.

> Pendaftaran akun baru memerlukan konfirmasi email. Pada versi demo ini pengiriman email konfirmasi masih terbatas, jadi gunakan akun demo di atas.

## Fitur

- **Pembukuan harian:** catat pemasukan, pengeluaran, dan prive, dengan saluran pembayaran (tunai, QRIS, transfer) dan kategori pengeluaran (HPP, biaya tetap, biaya lain).
- **Ringkasan usaha:** omzet, HPP, laba kotor, biaya tetap, laba bersih (prive tidak dihitung sebagai biaya), saldo kas, titik impas (BEP) estimasi, pertumbuhan dibanding bulan lalu, ringkasan per saluran, dan peringatan.
- **Segel laporan bulanan:** laporan dibuat sebagai PDF, lalu `dataHash` (sidik jari data) dan `fileHash` (sidik jari PDF) dicatat dalam satu transaksi di blockchain. Setelah disegel, transaksi bulan itu terkunci.
- **Verifikasi publik:** halaman `/v/<ID dokumen>` menampilkan status segel tanpa login, dan mendukung pengecekan file PDF di sisi pengguna.
- **Periksa data:** pemilik usaha dapat membandingkan data di database dengan yang tersegel.
- **Profil usaha:** nama, jenis usaha, kontak, dan peta lokasi (hanya kota yang ditampilkan di halaman publik).
- **Laporan PDF:** memuat ringkasan, analisis biaya, total per hari, rincian transaksi, bukti segel, dan kode QR.

## Cara kerja singkat

1. Data satu bulan diubah menjadi bentuk baku (kanonik). Dari situ dihitung hash harian yang saling terhubung, lalu digabung menjadi `dataHash` bulanan.
2. Tera membuat PDF laporan dan menghitung `fileHash` dari file tersebut.
3. `dataHash` dan `fileHash` dicatat ke kontrak **TeraRegistry** di jaringan Sepolia bersama ID dokumen. Kontrak ini tidak mengizinkan data yang sudah tercatat ditimpa.
4. Saat verifikasi, Tera menghitung ulang dan membandingkan dengan yang tercatat di blockchain. Perubahan apa pun terdeteksi.

Aturan perhitungan hash didokumentasikan di [`docs/SPEC.md`](docs/SPEC.md) dan diuji dengan vektor uji yang dihitung ulang secara independen.

## Batasan yang kami akui

- Segel membuktikan bahwa laporan **tidak berubah sejak disegel**.
- Demo memakai jaringan uji **Sepolia**, bukan jaringan utama.
- Titik impas (BEP) adalah estimasi dan bergantung pada kategori pengeluaran yang dipilih pemilik usaha.
- Tera adalah aplikasi pembukuan, bukan aplikasi kasir (POS).
- Saat ini penyegelan dilakukan per bulan.

## Teknologi

| Bagian | Teknologi |
|---|---|
| Aplikasi web (frontend dan backend) | Next.js 16, React 19, TypeScript |
| Basis data dan autentikasi | Supabase (PostgreSQL, Auth, Row Level Security) |
| Blockchain | Solidity 0.8.24, OpenZeppelin, Foundry, viem, Ethereum Sepolia |
| PDF dan QR | pdf-lib, qrcode |
| Validasi | zod |
| Peta | Leaflet dan OpenStreetMap |
| Pengujian | Vitest, Foundry |
| Hosting | Vercel |

## Struktur repositori

Repositori ini adalah monorepo: frontend, backend, kontrak pintar, dan skema basis data berada dalam satu repo.

```
app/          halaman dan rute API (Next.js)
components/   komponen antarmuka
lib/          logika inti: hash, chain, seal, verify, reports, metrics, pdf
contracts/    kontrak pintar TeraRegistry (Foundry), tes, dan laporan tinjauan keamanan
supabase/     migrasi basis data
scripts/      skrip bantu (data contoh, vektor hash independen, pratinjau PDF)
docs/         spesifikasi, desain, dan catatan penyebaran
```

## Menjalankan secara lokal

Memerlukan Node.js, sebuah proyek Supabase, dan akses RPC Sepolia.

```bash
npm install
npm run dev
```

Konfigurasi memakai variabel lingkungan di `.env.local` (tidak disertakan di repositori). Nama variabel yang dipakai:

```
SUPABASE_SERVICE_ROLE_KEY
DATABASE_URL
DATABASE_SSL_CA
SEPOLIA_RPC_URL
PLATFORM_PRIVATE_KEY
PLATFORM_ADDRESS
TERA_CONTRACT_ADDRESS
SEAL_MODE
APP_BASE_URL
```

Variabel koneksi Supabase untuk klien juga diperlukan. Jangan pernah mengunggah nilai kunci atau kunci privat ke repositori.

Perintah yang tersedia:

```bash
npm run test        # tes unit
npm run test:db     # tes integrasi ke basis data
npm run build       # build produksi
npm run db:seed     # isi data contoh (lihat opsi di scripts/seed-options.mjs)
npm run pdf:preview # pratinjau PDF laporan
```

Kontrak diuji dengan Foundry:

```bash
cd contracts
forge test
```

## Keamanan

- Akses data dilindungi Row Level Security di basis data, bukan hanya di antarmuka.
- Periode yang sudah disegel dikunci oleh pemicu di basis data.
- Penyegelan hanya dapat dilakukan lewat dompet platform (kontrak memakai kepemilikan dua langkah), dan kontrak tidak mengizinkan penimpaan.
- Halaman verifikasi publik hanya menampilkan informasi minimal dan dibatasi lajunya.
- Tinjauan keamanan kontrak ada di [`contracts/audit/pashov-report.md`](contracts/audit/pashov-report.md).

## Tim

Dikembangkan untuk Techcomfest 2027 oleh tim Tera.
