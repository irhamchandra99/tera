# SPEC Tera (spesifikasi teknis)

Dokumen ini adalah sumber kebenaran untuk aturan hash, data, alur, dan API. Jika kode dan dokumen ini berbeda, hentikan dan tanyakan ke Irham sebelum mengubah salah satunya.

## 1. Istilah
- **Usaha (business):** satu UMKM milik satu pemilik.
- **Periode:** satu bulan kalender, format `YYYY-MM`. Status: `open` atau `sealed`.
- **Transaksi:** satu catatan pemasukan (`in`) atau pengeluaran (`out`) dengan nominal rupiah bulat.
- **dataHash:** sidik jari SHA-256 dari data transaksi satu periode (lihat bagian 3).
- **fileHash:** sidik jari SHA-256 dari byte file PDF laporan final.
- **docId:** ID dokumen laporan, format `TERA-` + 8 karakter huruf besar/angka acak (regex `^TERA-[A-Z0-9]{8}$`), dibuat sebelum PDF dibuat. Karakter dipilih dengan generator acak yang aman secara kriptografis (`crypto.randomInt` di Node atau `crypto.getRandomValues` dengan rejection sampling agar tidak bias), bukan `Math.random`. Kolom `reports.doc_id` unik; jika insert bentrok dengan `doc_id` yang sudah ada, buat `docId` baru.
- **Segel:** proses menghitung dataHash, membuat PDF, menghitung fileHash, mengirim keduanya ke blockchain, lalu mengunci periode.

## 2. Aturan bisnis
- BR-01 Setiap usaha hanya melihat dan mengubah datanya sendiri.
- BR-02 Transaksi hasil suara berstatus `draft` sampai pengguna menekan Konfirmasi. Hanya `confirmed` yang masuk rekap, hash, dan laporan.
- BR-03 Transaksi `confirmed` dapat diedit atau dihapus selama periodenya `open`. Setiap perubahan masuk `audit_logs`.
- BR-04 Periode `sealed` terkunci. Koreksi dibuat sebagai transaksi baru di periode `open`, dengan kolom `corrects_id` dan keterangan.
- BR-05 `created_at` diisi server. `trx_date` (tanggal transaksi) boleh dipilih pengguna hanya jika: tidak di masa depan (zona Asia/Jakarta) dan jatuh pada periode `open`.
- BR-06 Biaya blockchain ditanggung platform (wallet operasional). Pemilik usaha tidak menyentuh wallet.
- BR-07 Halaman verifikasi publik hanya menampilkan ringkasan dan total per hari; rincian hanya dengan token akses.
- BR-08 Tera membuktikan data tidak berubah sejak disegel, bukan kebenaran data awal.
- BR-09 Penyegelan hanya boleh untuk periode yang sudah berakhir atau hari ini adalah hari terakhir periode, dan hanya jika ada minimal 1 transaksi `confirmed`. (Untuk demo lomba, sediakan opsi pengembangan `ALLOW_SEAL_CURRENT_PERIOD=true` agar periode berjalan dapat disegel.)

## 3. Aturan hash (WAJIB, satu-satunya sumber)

Semua dihitung oleh modul `lib/hash/`. Fungsi SHA-256 menghasilkan string heksadesimal huruf kecil 64 karakter.

### 3.1 Normalisasi transaksi
Hanya transaksi `confirmed` pada periode itu. Untuk satu transaksi, bentuk array tetap:
```
[id, type, item, quantity, amount, corrects_id_or_null]
```
- `id`: UUID huruf kecil.
- `type`: `"in"` atau `"out"`.
- `item`: teks setelah `trim()`, spasi berurutan dipadatkan jadi satu, Unicode dinormalkan ke NFC.
- `quantity`: bilangan bulat >= 1, atau `null` jika tidak ada.
- `amount`: bilangan bulat rupiah >= 0 (tanpa desimal, tanpa pemisah ribuan).
- `corrects_id_or_null`: UUID atau `null`.

### 3.2 Hash harian (berantai)
Untuk setiap tanggal `d` dalam periode, urut dari tanggal 1 sampai tanggal terakhir bulan itu (termasuk hari tanpa transaksi):
1. Ambil transaksi dengan `trx_date = d`, urutkan menurut `created_at` naik, lalu `id` naik.
2. `dayCanon = JSON.stringify({ d: "YYYY-MM-DD", t: [array transaksi bentuk 3.1] })` (tanpa spasi tambahan, urutan kunci persis `d` lalu `t`).
3. `prev` = `"GENESIS|<businessId>|<period>"` untuk hari pertama; selain itu hash harian sebelumnya.
4. `dailyHash[d] = sha256(prev + "|" + dayCanon)`.

### 3.3 dataHash bulanan
```
dataHash = sha256(businessId + "|" + period + "|" + dailyHash[1] + "|" + ... + "|" + dailyHash[N])
```

### 3.4 fileHash
`fileHash = sha256(byte file PDF final)`. Dihitung dari byte yang disimpan di Storage. Di browser pakai `crypto.subtle.digest("SHA-256", arrayBuffer)`.

### 3.5 Yang dikirim ke blockchain
Hash heksadesimal 64 karakter diubah menjadi `bytes32` dengan awalan `0x`. Ada dua mode, dipilih lewat `SEAL_MODE` (default `contract`) dan dicatat di `reports.seal_mode`:

- **Mode `contract` (utama):** panggil `seal(docId, dataHash, fileHash)` pada kontrak `TeraRegistry` (bagian 14) dari wallet `PLATFORM_ADDRESS` (owner kontrak). Tunggu receipt berstatus sukses, simpan `tx_hash`.
- **Mode `tx-data` (cadangan):** satu transaksi Sepolia dari `PLATFORM_ADDRESS` ke `PLATFORM_ADDRESS` (nol ETH) dengan `data` = `0x` + `dataHash` + `fileHash` (64 byte). Simpan `tx_hash`.

Kedua mode menyimpan hash yang sama persis; verifikasi memilih cara baca berdasarkan `reports.seal_mode`.

Nonce pengiriman dari wallet platform (versi MVP): ambil nonce lewat `getTransactionCount(PLATFORM_ADDRESS, "pending")` tepat sebelum mengirim. Jika node menolak karena nonce bentrok (`nonce too low` atau `replacement transaction underpriced`), ambil nonce baru dengan cara yang sama dan coba kirim ulang **satu kali**. Jika masih ditolak, perlakukan sebagai transaksi tidak terkirim (bagian 5 langkah 10). Pengembangan lanjut (bukan MVP): serialkan pengiriman dengan kunci advisory Postgres (misalnya `pg_advisory_xact_lock` dengan kunci tetap) yang dipegang dari pengambilan nonce sampai `tx_hash` diterima node; ini butuh koneksi Postgres langsung, bukan `supabase-js`.

Batas gas (`gas`) setiap transaksi segel **WAJIB** diambil dari estimasi node Sepolia tepat sebelum mengirim (`publicClient.estimateContractGas` untuk mode `contract`, `estimateGas` untuk mode `tx-data`), lalu ditambah margin dari env `SEAL_GAS_MARGIN_PERCENT` (bilangan bulat, default `20`): `gas = estimate * (100n + margin) / 100n`. Dilarang memakai angka gas tetap atau angka dari tes lokal. Data ukur 7 Des 2026: `seal` memakai 352.915 gas di Sepolia, sedangkan tes lokal Foundry hanya sekitar 90 ribu; deploy memakai 2.548.497 gas. Penyebabnya: Sepolia sudah memakai repricing gas Glamsterdam (EIP-8037), sementara EVM lokal Foundry 1.5.1 belum, sehingga estimasi lokal terlalu rendah. Jika estimasi node gagal karena revert (misalnya `AlreadySealed`), jangan kirim transaksi; tangani seperti revert pada bagian 5 langkah 8.

Pengiriman tidak dianggap gagal hanya karena receipt belum datang. `tx_hash` disimpan sebelum menunggu receipt, dan timeout ditangani dengan memeriksa chain, bukan dengan rollback (bagian 5 langkah 8 dan 5.2). Pada mode `contract`, revert `AlreadySealed` diperiksa dengan `getSeal`: hash sama persis berarti sukses (idempoten).

### 3.6 Membaca dari blockchain
- **Mode `contract`:** `publicClient.readContract({ address: TERA_CONTRACT_ADDRESS, abi, functionName: "getSeal", args: [docId] })` mengembalikan `dataHash`, `fileHash`, `sealedAt`. Jika `sealedAt` = 0, dokumen tidak tercatat. Pastikan alamat kontrak yang dibaca sama dengan `TERA_CONTRACT_ADDRESS` (jangan menerima alamat dari data pengguna). `tx_hash` dipakai hanya untuk tautan Etherscan.
- **Mode `tx-data`:** `publicClient.getTransaction({ hash })`, lalu pastikan `from` sama dengan `PLATFORM_ADDRESS` (tolak jika berbeda); `input` dipecah: 32 byte pertama = dataHash, 32 byte berikutnya = fileHash; waktu blok dari `getBlock` untuk tanggal segel.

### 3.7 Tes wajib untuk `lib/hash/`
- Data yang sama, urutan input berbeda, menghasilkan hash yang sama.
- Mengubah satu nominal, satu huruf `item`, atau satu tipe mengubah dataHash.
- Mengubah transaksi hari ke-3 mengubah hash harian hari 3 dan semua hari sesudahnya, hari sebelumnya tetap.
- Hari tanpa transaksi tetap masuk rantai.
- `fileHash` dari byte yang sama selalu sama; satu byte berbeda menghasilkan hash berbeda.
- Dua usaha dengan data identik menghasilkan dataHash berbeda (karena `businessId`).
- Contoh vektor tetap (golden test): simpan satu input dan hash hasil agar perubahan tak sengaja pada canonicalize langsung terdeteksi.

## 4. Skema data (Supabase, Postgres)

```sql
create table businesses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  type text,
  created_at timestamptz not null default now()
);

create table periods (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  period text not null check (period ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  status text not null default 'open' check (status in ('open','sealed')),
  sealed_at timestamptz,
  unique (business_id, period)
);

create table transactions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  period text not null,
  trx_date date not null,
  type text not null check (type in ('in','out')),
  item text not null,
  quantity int check (quantity is null or quantity >= 1),
  amount bigint not null check (amount >= 0),
  source text not null default 'manual' check (source in ('manual','voice')),
  status text not null default 'confirmed' check (status in ('draft','confirmed')),
  corrects_id uuid references transactions(id),
  note text,
  created_at timestamptz not null default now()
);
create index on transactions (business_id, period, trx_date);

create table reports (
  id uuid primary key default gen_random_uuid(),
  doc_id text not null unique check (doc_id ~ '^TERA-[A-Z0-9]{8}$'),
  business_id uuid not null references businesses(id) on delete cascade,
  period text not null,
  data_hash text not null,
  file_hash text not null,
  file_path text not null,
  tx_hash text not null,                -- disimpan sebelum menunggu receipt (bagian 5 langkah 7); diganti saat kirim ulang (5.2)
  submitted_at timestamptz not null default now(),  -- waktu transaksi terakhir dikirim, dasar batas waktu kirim ulang (5.2); disetujui 6 Des 2026
  seal_mode text not null default 'contract' check (seal_mode in ('contract','tx-data')),
  status text not null default 'pending' check (status in ('pending','sealed')),  -- pending = menunggu konfirmasi
  sealed_at timestamptz,                 -- diisi saat status menjadi 'sealed'
  unique (business_id, period)
);

create table daily_hashes (
  business_id uuid not null references businesses(id) on delete cascade,
  period text not null,
  trx_date date not null,
  hash text not null,
  prev_hash text not null,
  primary key (business_id, trx_date)
);

create table share_tokens (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references reports(id) on delete cascade,
  token_hash text not null unique,   -- sha256 dari token; token mentah tidak disimpan
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create table audit_logs (
  id bigint generated always as identity primary key,
  business_id uuid not null references businesses(id) on delete cascade,
  actor_id uuid,
  action text not null,       -- trx_create | trx_update | trx_delete | trx_confirm | period_seal | token_create | token_revoke
  entity text not null,
  entity_id text,
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now()
);
```

### 4.1 Aturan penguncian di database
- Trigger pada `transactions`: tolak `insert/update/delete` jika `periods.status = 'sealed'` untuk `(business_id, period)` (kecuali koreksi pada periode `open`), atau jika ada baris `reports` berstatus `pending` untuk `(business_id, period)` (data sedang menunggu konfirmasi segel dan tidak boleh berubah).
- Trigger pada `audit_logs`: tolak `update` dan `delete`.
- Tabel `reports` dan `daily_hashes` ditulis hanya oleh server (service role).

### 4.2 Row Level Security
- Aktifkan RLS di semua tabel di atas.
- `businesses`: pemilik hanya melihat baris dengan `owner_id = auth.uid()`.
- Tabel lain: izinkan akses jika `business_id` milik `auth.uid()` (lewat subquery ke `businesses`).
- Halaman publik `/v/[docId]` membaca lewat route handler server (service role) dan hanya mengembalikan field yang diizinkan (BR-07), tidak lewat klien Supabase di browser.

## 5. Alur segel (`POST /api/reports/[period]/seal`)
Urutan wajib:
1. Verifikasi pengguna dan kepemilikan usaha; periode `open`; ada transaksi `confirmed`; periode memenuhi BR-09.
2. Kunci pengerjaan (cegah penyegelan ganda): tandai periode sedang diproses, atau gunakan transaksi database dan unique constraint pada `reports`.
3. Hitung hash harian dan `dataHash` (bagian 3) dari data terkini; simpan `daily_hashes`.
4. Buat `docId` (format dan generator di bagian 1).
5. Buat PDF final (bagian 5.1) berisi `docId`, QR, dan `dataHash` tercetak.
6. Hitung `fileHash` dari byte PDF; unggah PDF ke Storage (bucket privat `reports`). PDF **wajib sudah dibuat dan tersimpan sebelum transaksi dikirim** (langkah 7); jangan menunda pembuatan atau unggah PDF sampai setelah konfirmasi.
7. Kirim transaksi ke Sepolia sesuai `SEAL_MODE` (3.5). Begitu `tx_hash` diperoleh dan **sebelum menunggu receipt**, simpan baris `reports` dengan `status = 'pending'` (menunggu konfirmasi), `tx_hash`, `submitted_at`, `doc_id`, `data_hash`, `file_hash`, `file_path`, `seal_mode`, dan `sealed_at` kosong. Baris `pending` wajib sudah berisi `doc_id`, `data_hash`, `file_hash`, dan `file_path` (path PDF di Storage) yang final, sehingga rekonsiliasi (5.2) dapat menuntaskan segel hanya dari baris ini tanpa membuat ulang apa pun. Jika transaksi tidak terkirim sama sekali (tidak ada `tx_hash`), lanjut ke langkah 10.
8. Tunggu receipt dengan batas waktu. Hasilnya:
   - **Receipt sukses:** lanjut ke langkah 9.
   - **Timeout atau galat RPC:** jangan rollback. Pada mode `contract`, panggil `getSeal(docId)`. Jika `sealedAt != 0` dan `dataHash` serta `fileHash` sama persis dengan yang dikirim, perlakukan sebagai sukses dan lanjut ke langkah 9. Jika belum ada (`sealedAt = 0`), biarkan laporan `pending`, kembalikan pesan ramah "Segel sedang menunggu konfirmasi jaringan", dan selesaikan lewat rekonsiliasi (5.2). Pada mode `tx-data`, lakukan hal yang sama dengan `getTransactionReceipt(tx_hash)`.
   - **Revert `AlreadySealed` (mode `contract`):** panggil `getSeal(docId)`. Jika `dataHash` dan `fileHash` sama persis dengan yang dikirim, perlakukan sebagai sukses (idempoten, misalnya pengiriman ulang dari percobaan sebelumnya) dan lanjut ke langkah 9. Jika berbeda, itu konflik sungguhan: hentikan, catat galat di log server dengan `docId` dan kedua pasang hash, kembalikan galat `SEAL_CONFLICT`, lalu bersihkan seperti langkah 10. Jangan pernah mencoba ulang dengan `docId` yang sama.
   - **Revert lain:** lanjut ke langkah 10.
9. Dalam satu transaksi database: ubah `reports.status = 'sealed'` dan isi `sealed_at`, ubah `periods.status = 'sealed'` dan `sealed_at`, tulis `audit_logs` (`period_seal`).
10. Gagal pasti (transaksi tidak terkirim, revert selain `AlreadySealed` yang cocok, atau konflik): hapus baris `reports` yang `pending` (jika ada), hapus file yang sudah diunggah, jangan kunci periode, tampilkan galat ramah. Pengguna boleh mencoba lagi; percobaan baru setelah gagal pasti selalu memakai `docId` baru. Pengecualian: kirim ulang transaksi yang tidak pernah ter-mine (5.2 langkah 5) memakai `docId` yang sama.

Invarian: tidak ada periode `sealed` tanpa `tx_hash` dan tanpa seal on-chain yang hash-nya sama persis. Selama laporan `pending`, periode tidak boleh diubah (4.1) dan tidak boleh disegel ulang (unique `(business_id, period)` pada `reports`).

### 5.1 Isi PDF
- Header: nama usaha, periode, `docId`.
- Ringkasan: total pemasukan, total pengeluaran, laba bersih.
- Tabel total per hari (pemasukan, pengeluaran, laba).
- Lampiran: rincian seluruh transaksi urut tanggal.
- Kolom bukti: `dataHash`, tanggal segel, tulisan "Verifikasi di: `APP_BASE_URL/v/<docId>`", QR menuju URL itu.
- Catatan kecil: "Tera membuktikan dokumen ini tidak berubah sejak disegel; bukan jaminan kebenaran data awal."
- `fileHash` dan `tx_hash` TIDAK dicetak di dalam PDF (fileHash tidak bisa ada di dalam filenya sendiri; tx_hash ditampilkan di halaman verifikasi).

### 5.2 Rekonsiliasi laporan `pending`
Dijalankan saat pengguna membuka halaman laporan atau memanggil ulang `POST /api/reports/[period]/seal` untuk periode yang punya laporan `pending`. Rekonsiliasi otomatis tidak mengirim transaksi baru; kirim ulang hanya lewat aksi pengguna di langkah 5.
1. `getTransactionReceipt(tx_hash)`.
2. Belum ada receipt: tetap `pending`.
3. Receipt sukses: pada mode `contract`, pastikan `getSeal(docId)` mengembalikan hash yang sama persis, lalu jalankan langkah 9. Pada mode `tx-data`, pastikan `from` dan `input` sesuai (3.6), lalu jalankan langkah 9.
4. Receipt revert: pada mode `contract`, periksa `getSeal(docId)` seperti cabang `AlreadySealed` di langkah 8 (sama persis = sukses, lanjut langkah 9; berbeda atau kosong = langkah 10). Pada mode `tx-data`, jalankan langkah 10.
5. **Transaksi tidak pernah ter-mine.** Jika belum ada receipt, `getTransaction(tx_hash)` tidak menemukan transaksinya (sudah hilang dari mempool), dan `now() - submitted_at` sudah melewati `SEAL_PENDING_TIMEOUT_MINUTES` (default 30 menit, bisa diatur lewat variabel lingkungan), pada mode `contract` periksa `getSeal(docId)` dulu: jika sudah cocok, jalankan langkah 9. Jika belum, tampilkan aksi "Batalkan dan kirim ulang" kepada pemilik. Aksi ini:
   - membatalkan percobaan transaksi lama (tidak menghapus baris `reports`, tidak menghapus PDF, periode tetap terkunci);
   - mengirim ulang `seal(doc_id, data_hash, file_hash)` dengan `docId`, hash, dan PDF yang sama dari baris `pending` (tidak membuat ulang PDF atau `docId`), dengan aturan nonce di 3.5;
   - mengganti `tx_hash` dan `submitted_at`, lalu kembali ke langkah 8.

   Ini aman (idempoten): jika transaksi lama ternyata ikut ter-mine, salah satu transaksi akan revert `AlreadySealed` dengan hash yang sama, dan itu dianggap sukses. Pada mode `tx-data`, transaksi lama yang ikut ter-mine hanya menjadi catatan ganda dengan data yang sama; verifikasi memakai `tx_hash` yang tersimpan.

## 6. Alur verifikasi
### 6.1 Halaman publik `/v/[docId]` (server component)
1. Validasi format `docId` dengan `^TERA-[A-Z0-9]{8}$` (tanpa mengubah huruf atau memangkas spasi); tidak cocok: tampilkan "Dokumen tidak ditemukan". Cari `reports` berdasarkan `doc_id`. Tidak ada: tampilkan "Dokumen tidak ditemukan". Berstatus `pending`: tampilkan "Segel sedang menunggu konfirmasi jaringan" tanpa hasil verifikasi.
   Kontrak meng-hash `docId` sebagai byte mentah tanpa normalisasi, jadi `getSeal` selalu dipanggil dengan nilai `doc_id` dari baris `reports`, bukan dari URL atau input pengguna.
2. Baca dari blockchain sesuai `reports.seal_mode` (3.6): `dataHash`, `fileHash`, dan waktu segel, dengan validasi sumber (alamat kontrak atau `from`).
3. **Pemeriksaan data:** hitung ulang `dataHash` dari database (bagian 3) dan bandingkan dengan on-chain. Hasil: `cocok` / `tidak cocok`.
4. Tampilkan: status, nama usaha, periode, tanggal segel, total pemasukan/pengeluaran/laba, tabel total per hari (dari data tersegel), hash singkat, tautan ke Sepolia Etherscan (`https://sepolia.etherscan.io/tx/<tx_hash>`).
5. Tampilkan komponen **Unggah PDF** (6.2).
6. Jika URL memuat `?t=<token>` yang valid (belum kedaluwarsa, belum dicabut): tampilkan juga rincian transaksi. Token tidak valid: abaikan token, jangan tampilkan rincian, tampilkan pesan "Tautan tidak berlaku".

### 6.2 Unggah PDF (komponen klien)
1. Pengguna memilih file `.pdf`.
2. Browser membaca `arrayBuffer`, menghitung SHA-256. **File tidak dikirim ke server.**
3. Bandingkan dengan `fileHash` on-chain (diberikan halaman). Tampilkan hasil.
4. Tampilkan tabel gabungan hasil (pemeriksaan data x pemeriksaan file):

| Data | File | Pesan |
|---|---|---|
| cocok | cocok | Dokumen dan data asli, tidak berubah sejak disegel |
| cocok | tidak cocok | Data di sistem asli, tetapi PDF yang dipegang berbeda dari yang disegel |
| tidak cocok | cocok | PDF asli, tetapi data di database berubah setelah disegel |
| tidak cocok | tidak cocok | PDF dan data sama-sama berbeda dari yang disegel |
| cocok | belum diunggah | Data tersegel terverifikasi; dokumen di tangan pemeriksa belum dibuktikan |

5. Catatan di UI: pemeriksaan file hanya untuk PDF digital asli; hasil cetak atau PDF yang disimpan ulang akan menghasilkan hash berbeda.

## 7. API (route handler)
Semua input divalidasi dengan `zod`. Respons galat: `{ error: { code, message } }` dengan pesan Bahasa Indonesia yang ramah.

| Metode dan path | Fungsi | Auth |
|---|---|---|
| `POST /api/transactions` | Tambah transaksi (`trx_date`, `type`, `item`, `quantity?`, `amount`, `source`) | Pemilik |
| `GET /api/transactions?period=&type=&from=&to=` | Daftar transaksi | Pemilik |
| `PATCH /api/transactions/[id]` | Ubah transaksi (hanya periode `open`) | Pemilik |
| `DELETE /api/transactions/[id]` | Hapus (hanya periode `open`) | Pemilik |
| `POST /api/transactions/[id]/confirm` | Ubah `draft` menjadi `confirmed` | Pemilik |
| `GET /api/dashboard?period=` | Rekap harian dan bulanan, data grafik | Pemilik |
| `POST /api/reports/[period]/seal` | Proses segel (bagian 5) | Pemilik |
| `GET /api/reports` | Daftar laporan tersegel | Pemilik |
| `GET /api/reports/[id]/download` | Unduh PDF tersimpan (tanda tangan URL singkat) | Pemilik |
| `GET /api/verify/[docId]` | Data verifikasi publik (hanya field yang diizinkan) | Publik |
| `POST /api/share-tokens` | Buat token akses (`reportId`, `ttlDays`, default 7) | Pemilik |
| `DELETE /api/share-tokens/[id]` | Cabut token | Pemilik |
| `POST /api/voice/parse` | Parse kalimat jadi draf transaksi | Pemilik |
| `GET /api/readiness` | Skor kesiapan modal | Pemilik |

Catatan: token akses dibuat acak minimal 32 byte (base64url). Hanya `sha256(token)` disimpan. Token mentah ditampilkan sekali saat dibuat.

## 8. Halaman
| Rute | Isi |
|---|---|
| `/` | Landing page publik (bagian 15) |
| `/login` | Daftar dan masuk, lalu diarahkan ke `/dashboard` |
| `/dashboard` | Rekap harian dan bulanan, grafik, skor kesiapan modal |
| `/transactions` | Catat (form cepat, tombol suara), buku kas, filter, draf menunggu konfirmasi |
| `/reports` | Daftar periode, pratinjau, tombol Segel, daftar laporan tersegel, unduh PDF |
| `/share` | Buat dan cabut token akses, salin tautan |
| `/v/[docId]` | Verifikasi publik (bagian 6) |

## 9. Identitas visual dan UX
- Buat identitas sendiri (nama, logo sederhana, palet, tipografi) sebelum membangun UI. Tanpa template siap pakai. Simpan token desain (warna, spasi, radius, font) di Tailwind config agar konsisten.
- Bahasa Indonesia yang ringan. Tombol memakai kata kerja ("Simpan transaksi", "Segel laporan").
- Responsif, prioritaskan tampilan ponsel (pemilik warung memakai HP).
- Status hasil verifikasi memakai warna dan teks/ikon sekaligus (jangan hanya warna).
- Setiap kegagalan punya pesan yang menjelaskan apa yang terjadi dan apa yang bisa dilakukan.
- Halaman verifikasi harus jelas dalam 5 detik bagi orang awam: status besar di atas, penjelasan singkat di bawahnya.

## 10. Fitur tambahan
### 10.1 Audit log
Catat `trx_create`, `trx_update`, `trx_delete`, `trx_confirm`, `period_seal`, `token_create`, `token_revoke` dengan `before` dan `after`. Tampilkan riwayat per transaksi dan per periode di UI (tabel dengan waktu, pelaku, aksi).

### 10.2 Token akses
Default masa berlaku 7 hari (pilihan 1, 7, 30 hari). Dapat dicabut. Token ditolak jika kedaluwarsa atau dicabut. Tautan yang dibagikan: `APP_BASE_URL/v/<docId>?t=<token>`.

### 10.3 Skor kesiapan modal (indikator, bukan penilaian bank)
Total 100 poin:
- Lama pencatatan: `min(hariSejakTransaksiPertama / 90, 1) * 40`.
- Konsistensi: `(jumlahHariAdaTransaksiDalam30HariTerakhir / 30) * 30`.
- Laba bulan lalu positif: 15 poin jika laba > 0.
- Laporan tersegel: `min(jumlahLaporanTersegel / 3, 1) * 15`.

Kategori: `< 40` "Belum siap", `40-69` "Mulai siap", `>= 70` "Siap diajukan". Tampilkan rincian per komponen dan catatan: "Ini indikator internal Tera, bukan keputusan bank atau jaminan pinjaman." Bobot dan ambang dapat disesuaikan (simpan sebagai konstanta di `lib/scoring/`).

### 10.4 Input suara
- Browser: Web Speech API (`id-ID`) mengubah suara menjadi teks. Jika tidak didukung, sembunyikan tombol suara dan tampilkan input manual saja.
- `POST /api/voice/parse` menerima `{ text }`, memanggil LLM dari server, dan mengembalikan:
```json
{
  "transactions": [
    { "type": "in", "item": "es teh", "quantity": 12, "amount": 60000 }
  ],
  "unparsed": ["kalimat yang tidak dipahami"]
}
```
- Aturan: `amount` = total rupiah untuk baris itu. "ribu" = x1.000, "juta" = x1.000.000. Jika harga tidak disebut dan tidak bisa disimpulkan, jangan menebak: masukkan ke `unparsed`.
- Respons LLM wajib divalidasi dengan `zod`; jika gagal validasi, ulangi sekali, lalu jatuh ke parser aturan cadangan (`lib/voice/rule-parser.ts`, pola "laku N item", "beli X N ribu") dan terakhir ke pesan "Tidak dipahami, coba input manual".
- Hasil parse disimpan sebagai transaksi `draft`; pengguna mengonfirmasi satu per satu atau sekaligus.
- Untuk lomba gunakan data contoh saja pada fitur LLM; jangan mengirim data usaha nyata ke layanan gratis. Jangan mencatat teks suara pengguna di log server.
- Tangani batas pemakaian dan galat jaringan dengan pesan ramah.

### 10.5 Unggah PDF untuk dicek
Lihat 6.2.

## 11. Pengujian
- Unit: `lib/hash/` (bagian 3.7), `lib/scoring/`, `lib/voice/rule-parser.ts`, generator `docId` (hasil selalu cocok `^TERA-[A-Z0-9]{8}$`, memakai sumber acak kriptografis, bukan `Math.random`), validasi `docId` di halaman verifikasi (menolak awalan lain, huruf kecil, spasi, dan panjang berbeda).
- Integrasi: alur segel (dengan klien blockchain yang di-mock) termasuk skenario: transaksi tidak terkirim (langkah 10), receipt timeout lalu `getSeal` cocok (sukses) dan belum ada (tetap `pending`), `AlreadySealed` dengan hash sama (sukses idempoten) dan berbeda (`SEAL_CONFLICT`), rekonsiliasi 5.2, kirim ulang setelah `SEAL_PENDING_TIMEOUT_MINUTES` dengan `docId` yang sama (termasuk kasus transaksi lama ikut ter-mine), dan dua segel bersamaan: boleh bentrok nonce sekali (satu coba ulang sesuai 3.5), tetapi keduanya harus akhirnya sukses dengan nonce berbeda; penguncian periode; RLS (usaha A tidak bisa membaca usaha B).
- Manual sebelum rilis: ubah satu angka di database setelah segel, verifikasi harus "tidak cocok"; ubah satu karakter di PDF, unggah, harus "tidak cocok"; PDF asli harus "cocok".

## 12. Keamanan (ringkas)
- Rahasia hanya di server (lihat CLAUDE.md). Jangan pernah mencatat `PLATFORM_PRIVATE_KEY` di log.
- Validasi semua input di server. Jangan percaya `period`, `business_id`, atau `trx_date` dari klien tanpa pengecekan kepemilikan dan aturan BR-05.
- Endpoint publik dibatasi: hanya field yang diizinkan, tanpa `business_id`, tanpa rincian kecuali token valid. Pertimbangkan pembatasan laju (rate limit) sederhana.
- Unduh PDF memakai URL bertanda tangan singkat dari Storage privat.
- Pesan galat tidak membocorkan detail internal.

## 13. Keputusan terbuka (tanyakan ke Irham, jangan menebak)
- Nama produk dan identitas visual final.
- Penyedia LLM dan model.
- (Sudah diputuskan) Memakai kontrak `TeraRegistry` (bagian 14), dengan mode `tx-data` sebagai cadangan.
- (Sudah diputuskan, 6 Des 2026) Kolom `reports.submitted_at` ditambahkan sebagai dasar batas waktu kirim ulang segel `pending` (5.2 langkah 5).
- (Sudah diputuskan, 6 Des 2026) Kolom `reports.status` (`pending`/`sealed`, default `pending`) ditambahkan, dan `reports.sealed_at` boleh kosong sampai status `sealed` (5 langkah 7 dan 5.2).
- Apakah `trx_date` boleh mundur dalam periode `open` (BR-05, default: boleh).
- Apakah segel periode berjalan diizinkan untuk demo (BR-09, default: lewat flag pengembangan).

## 14. Smart contract `TeraRegistry` (Solidity + Foundry, folder `contracts/`)

Tujuan: mencatat hash dokumen dengan cara yang rapi, hemat, dan tidak bisa ditimpa. Kontrak hanya menyimpan hash dan waktu, tidak menyimpan data usaha.

### 14.1 Antarmuka
- Penyimpanan: `mapping(bytes32 => Seal)` dengan kunci `keccak256(bytes(docId))`; `Seal { bytes32 dataHash; bytes32 fileHash; uint64 sealedAt; }`.
- Kepemilikan: `contract TeraRegistry is Ownable2Step` dari OpenZeppelin Contracts v5 (`@openzeppelin/contracts/access/Ownable2Step.sol`, terpasang v5.7.0). Konstruktor `constructor(address initialOwner) Ownable(initialOwner)`; `initialOwner` diisi alamat wallet operasional (`PLATFORM_ADDRESS`) saat deploy.
- Fungsi kepemilikan dari OZ: `owner()`, `pendingOwner()`, `transferOwnership(address newOwner)` (hanya owner, langkah 1: menetapkan `pendingOwner`), `acceptOwnership()` (hanya `pendingOwner`, langkah 2: owner berpindah).
- `function renounceOwnership() public view override onlyOwner` selalu revert dengan `RenounceDisabled()`. Alasan: tanpa owner tidak ada yang bisa memanggil `seal`, sehingga platform lumpuh permanen.
- `function seal(string calldata docId, bytes32 dataHash, bytes32 fileHash) external onlyOwner`.
- `function getSeal(string calldata docId) external view returns (bytes32 dataHash, bytes32 fileHash, uint64 sealedAt)`; `sealedAt = 0` berarti tidak ada.
- `event Sealed(bytes32 indexed docKey, string docId, bytes32 dataHash, bytes32 fileHash, uint64 sealedAt)`. Event kepemilikan dari OZ: `OwnershipTransferStarted`, `OwnershipTransferred`.
- Error bawaan OZ: `OwnableUnauthorizedAccount(address account)` (pemanggil bukan owner, atau bukan `pendingOwner` saat `acceptOwnership`) dan `OwnableInvalidOwner(address owner)` (konstruktor menerima alamat nol).
- Error khusus: `AlreadySealed()`, `EmptyHash()`, `EmptyDocId()`, `RenounceDisabled()`.

### 14.2 Aturan
- `seal` menolak jika bukan `owner` (`OwnableUnauthorizedAccount`), `docId` kosong (`EmptyDocId`), `dataHash` atau `fileHash` bernilai nol (`EmptyHash`), atau `docId` sudah pernah disegel (`AlreadySealed`; data tidak boleh ditimpa).
- `sealedAt = uint64(block.timestamp)`.
- Tidak ada fungsi untuk mengubah atau menghapus seal.
- Pergantian owner hanya lewat dua langkah (`transferOwnership` lalu `acceptOwnership`), sehingga salah ketik alamat tidak langsung memindahkan kendali. `transferOwnership(address(0))` pada `Ownable2Step` tidak memindahkan owner, hanya membatalkan transfer yang tertunda. `renounceOwnership` selalu ditolak.
- Tidak menerima ETH (tanpa `receive` dan `fallback` payable).
- Tanpa `ReentrancyGuard`: kontrak tidak menerima ETH dan tidak memanggil kontrak lain, jadi tidak ada jalur reentrancy.
- Gunakan Solidity `0.8.24` (Foundry dikunci ke `solc 0.8.24`, optimizer aktif dengan 200 runs). Dependensi eksternal hanya OpenZeppelin Contracts v5 (remapping `@openzeppelin/=lib/openzeppelin-contracts/`).
- Urutan pengecekan di `seal`: (1) `onlyOwner`, (2) `docId` kosong → `EmptyDocId`, (3) `dataHash` atau `fileHash` nol → `EmptyHash`, (4) `docId` sudah tercatat → `AlreadySealed`. Jika beberapa kondisi gagal sekaligus, yang muncul adalah error pertama menurut urutan ini.

### 14.3 Tes Foundry (wajib lulus sebelum deploy)
- Konstruktor: `owner()` sama dengan `initialOwner`; `initialOwner = address(0)` ditolak (`OwnableInvalidOwner`).
- `seal` oleh owner berhasil, `getSeal` mengembalikan nilai yang sama, event `Sealed` keluar dengan argumen benar.
- Bukan owner ditolak (`OwnableUnauthorizedAccount` dengan alamat pemanggil).
- `docId` yang sama dua kali ditolak (`AlreadySealed`), nilai lama tidak berubah.
- Hash nol ditolak (`EmptyHash`, untuk `dataHash` dan `fileHash` masing-masing) dan `docId` kosong ditolak (`EmptyDocId`).
- `getSeal` untuk `docId` yang tidak ada mengembalikan `sealedAt = 0`.
- Transfer dua langkah:
  - `transferOwnership` hanya oleh owner (bukan owner: `OwnableUnauthorizedAccount`); setelahnya `pendingOwner()` = calon owner, `owner()` belum berubah, dan owner lama masih bisa `seal`.
  - `acceptOwnership` oleh selain `pendingOwner` ditolak (`OwnableUnauthorizedAccount`).
  - Setelah `acceptOwnership` oleh calon owner: `owner()` = owner baru, `pendingOwner()` = alamat nol, owner baru bisa `seal`, owner lama ditolak (`OwnableUnauthorizedAccount`).
  - `transferOwnership(address(0))` membatalkan transfer tertunda: `pendingOwner()` kembali nol, calon sebelumnya tidak bisa `acceptOwnership`.
- Renounce ditolak: `renounceOwnership` oleh owner revert `RenounceDisabled`, oleh bukan owner revert `OwnableUnauthorizedAccount`; `owner()` tidak berubah.
- Fuzz (1000 runs): `seal` dengan `docId` dan hash acak yang valid lalu `getSeal` selalu mengembalikan nilai yang sama; pemanggil acak selain owner selalu ditolak.

### 14.4 Deploy
- Deploy ke Sepolia dengan skrip Foundry (`script/Deploy.s.sol`) memakai wallet khusus testnet. Jangan menaruh private key di repositori; pakai environment variable atau keystore Foundry.
- Simpan alamat kontrak di `TERA_CONTRACT_ADDRESS`. Ekspor ABI ke `lib/chain/abi.ts`.
- Opsional: verifikasi kode sumber di Sepolia Etherscan agar event dan fungsi terbaca juri.
- **Alamat Sepolia (resmi, terverifikasi di Etherscan):** `0xc29B65A9d5a1a75b5Fe8bB01e23Eb85242b2B92C`, owner `0xC598F7050c94DeE1dD70A7b2D32C98B759065b91`. Rincian deploy dan riwayat ada di `docs/DEPLOYMENTS.md`.

## 15. Landing page dan rute publik

### 15.1 Alur
Pengunjung membuka `/` (landing) → klik Masuk atau Daftar → `/login` → `/dashboard`. Pengguna yang sudah login dan membuka `/login` langsung diarahkan ke `/dashboard`.

### 15.2 Rute publik dan terlindungi
- Publik: `/`, `/login`, `/v/*`, `/api/verify/*`, aset statis.
- Terlindungi (wajib login; jika belum, arahkan ke `/login`): `/dashboard`, `/transactions`, `/reports`, `/share`, dan semua `/api/*` selain `/api/verify/*`. Implementasikan lewat middleware Next.js dan tetap validasi sesi di setiap route handler (jangan hanya mengandalkan middleware).

### 15.3 Isi landing page
- Hero: satu kalimat nilai ("Catat mudah, segel laporan, buktikan ke bank") dan tombol Masuk/Daftar.
- Cara kerja 3 langkah: Catat, Segel, Verifikasi (hero: "Catat jelas, laporan terpercaya").
- Contoh hasil verifikasi (cocok dan tidak cocok) sebagai ilustrasi.
- Kolom **Cek keaslian laporan**: input `docId` yang mengarah ke `/v/<docId>`.
- Catatan jujur singkat: "Tera membuktikan laporan tidak berubah sejak disegel, bukan kebenaran data awal."
- Responsif, desain sendiri (tanpa template), mengikuti bagian 9.
