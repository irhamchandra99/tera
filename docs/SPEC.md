# SPEC Tera (spesifikasi teknis)

Dokumen ini adalah sumber kebenaran untuk aturan hash, data, alur, dan API. Jika kode dan dokumen ini berbeda, hentikan dan tanyakan ke Irham sebelum mengubah salah satunya.

## 1. Istilah
- **Usaha (business):** satu UMKM milik satu pemilik.
- **Periode:** satu bulan kalender, format `YYYY-MM`. Status: `open` atau `sealed`.
- **Transaksi:** satu catatan pemasukan (`in`), pengeluaran usaha (`out`), atau prive (`prive`, uang usaha yang diambil pemilik untuk keperluan pribadi) dengan nominal rupiah bulat dan satu saluran pembayaran.
- **Saluran pembayaran (`channel`):** `cash` (Tunai), `qris` (QRIS), atau `transfer` (Transfer). Nilai kolom memakai bahasa Inggris; label di UI dan PDF memakai Bahasa Indonesia.
- **Laporan:** bulanan (`monthly`, satu periode `YYYY-MM`) atau tahunan (`annual`, satu tahun `YYYY`). Keduanya memakai format `docId`, kontrak, dan jalur segel yang sama.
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
- BR-10 Prive mengurangi saldo kas, tetapi bukan biaya usaha: prive tidak masuk total pengeluaran dan tidak mengurangi laba bersih (bagian 16).
- BR-11 Laporan tahunan hanya boleh disegel jika: (a) tahun itu sudah berakhir menurut zona Asia/Jakarta, atau `ALLOW_SEAL_CURRENT_PERIOD=true`; (b) setiap bulan pada tahun itu yang memiliki minimal satu transaksi `confirmed` sudah punya laporan bulanan berstatus `sealed`; (c) ada minimal satu laporan bulanan tersegel pada tahun itu. Jika tidak terpenuhi, tolak dengan kode `ANNUAL_NOT_READY` dan pesan yang menyebut bulan mana yang belum disegel (misalnya "Bulan Maret dan Juli 2026 belum disegel. Segel dulu laporan bulanannya.").
- BR-12 Data contoh hanya dibuat oleh skrip seed di server dengan `source = 'sample'`. API menolak `source = 'sample'` dari klien. Setiap tampilan, PDF, dan halaman verifikasi yang memuat transaksi `sample` wajib berlabel "Data contoh" (bagian 17).

## 3. Aturan hash (WAJIB, satu-satunya sumber)

Semua dihitung oleh modul `lib/hash/`. Fungsi SHA-256 menghasilkan string heksadesimal huruf kecil 64 karakter.

### 3.0 Data kanonis (dibekukan 7 Des 2026)
Aturan di bagian ini menentukan byte yang di-hash. Mengubah satu aturan mengubah semua hash, sehingga laporan yang sudah disegel tidak bisa diverifikasi lagi. Perubahan hanya boleh dengan persetujuan Irham, dicatat di bagian 13, dan disertai pembaruan vektor uji (11.1).

**Serialisasi JSON kanonis (`canonicalJson`)**
- Objek: kunci diurutkan naik menurut urutan code unit. Semua kunci yang dipakai berupa ASCII huruf kecil dan `_`, sehingga urutannya sama dengan urutan byte. Tidak ada spasi atau baris baru di luar string.
- Array: urutan elemen ditentukan aturan di bagian ini (misalnya urutan transaksi dalam satu hari), bukan urutan dari pemanggil.
- String: di-escape seperti `JSON.stringify` ECMAScript: `"` menjadi `\"`, `\` menjadi `\\`, karakter kontrol U+0000 sampai U+001F menjadi `\b`, `\f`, `\n`, `\r`, `\t`, atau `\u00xx` (heks huruf kecil). Karakter non-ASCII dan `/` tidak di-escape. String wajib Unicode valid (tanpa surrogate tunggal); jika tidak, tolak.
- Angka: hanya bilangan bulat aman (`Number.isSafeInteger`), ditulis desimal tanpa tanda `+`, tanpa nol di depan, tanpa titik, tanpa eksponen. Bilangan negatif hanya muncul pada ringkasan tahunan (`net_profit`). Float, `NaN`, `Infinity`, `-0`, dan nilai di luar rentang aman ditolak dengan galat; jangan dibulatkan.
- Literal `null`, `true`, `false` apa adanya. `undefined` dan kunci yang tidak terdaftar di bagian ini ditolak.
- String hasil di-encode UTF-8, lalu di-hash.

**SHA-256:** `sha256(s)` = SHA-256 dari byte UTF-8 string `s`, hasil heksadesimal huruf kecil 64 karakter. Untuk blockchain, hash diubah menjadi `bytes32` = `0x` + 64 karakter heks (3.5).

**Normalisasi teks** (untuk `item` dan `note`), berurutan: (1) Unicode NFC (`normalize("NFC")`); (2) setiap rangkaian whitespace (`/\s+/gu`, termasuk spasi tak terputus U+00A0) diganti satu spasi U+0020; (3) buang spasi di awal dan akhir. Huruf besar dan kecil tidak diubah. Normalisasi dilakukan saat menyimpan (API) dan diulang saat hashing; hasilnya sama karena normalisasi idempoten.

**Transaksi kanonis.** Hanya transaksi `status = 'confirmed'`. Satu transaksi menjadi objek dengan tepat 10 kunci berikut (ditulis sesuai urutan kunci kanonis):

| Kunci | Kolom | Tipe | Aturan |
|---|---|---|---|
| `amount` | `amount` | bilangan bulat | rupiah bulat, `0 <= amount <= 1000000000000`, tanpa desimal dan pemisah ribuan |
| `channel` | `channel` | string | `"cash"`, `"qris"`, atau `"transfer"` |
| `corrects_id` | `corrects_id` | string atau `null` | UUID huruf kecil |
| `created_at` | `created_at` | string | waktu server dalam UTC, format `YYYY-MM-DDTHH:mm:ss.sssZ` (selalu 3 digit milidetik dan akhiran `Z`), dibentuk oleh kode `lib/hash/` (lihat aturan `created_at` di bawah tabel). Kolom bertipe `timestamptz(3)` sehingga tidak ada presisi di bawah milidetik |
| `id` | `id` | string | UUID huruf kecil |
| `item` | `item` | string | setelah normalisasi teks; tidak boleh kosong |
| `note` | `note` | string atau `null` | setelah normalisasi teks; string kosong menjadi `null` |
| `quantity` | `quantity` | bilangan bulat atau `null` | `>= 1` |
| `source` | `source` | string | `"manual"`, `"voice"`, atau `"sample"` |
| `type` | `type` | string | `"in"`, `"out"`, atau `"prive"` |

**Aturan `created_at`:** string kanonis selalu dibentuk oleh kode, tidak pernah memakai teks waktu bawaan database atau PostgREST. Teks bawaan bisa berbeda untuk instan yang sama, misalnya `2026-11-03 02:15:09.12+00`, `2026-11-03T09:15:09.12+07:00` (zona sesi berbeda), atau tanpa pecahan detik bila milidetiknya 0. `lib/hash/` mengurai nilai menjadi instan waktu (`Date`), lalu menulis `toISOString()`, yang selalu menghasilkan UTC, 3 digit milidetik, dan akhiran `Z`. Masukan tanpa zona waktu atau dengan lebih dari 3 digit pecahan detik ditolak dengan galat (jangan dipotong atau dibulatkan diam-diam).

Contoh satu transaksi kanonis (satu baris, tanpa spasi):
```
{"amount":60000,"channel":"qris","corrects_id":null,"created_at":"2026-11-03T02:15:09.120Z","id":"0b6e3c1a-4d2f-4e8a-9c71-2f5d8a1b3c4e","item":"Es teh","note":null,"quantity":12,"source":"manual","type":"in"}
```

**Hari kanonis:** `{"d":"YYYY-MM-DD","t":[...]}`. `t` berisi transaksi kanonis dengan `trx_date = d`, diurutkan menurut `created_at` kanonis naik (perbandingan string), lalu `id` naik (perbandingan byte). Hari tanpa transaksi ditulis `"t":[]`.

**Ikut di-hash lewat struktur, bukan sebagai kunci transaksi:** `business_id` dan `period` (lewat genesis 3.2 dan rumus 3.3), serta `trx_date` (lewat `d`).

**Tidak di-hash:**
- `status`: hanya penyaring. `confirmed` masuk, `draft` tidak.
- Seluruh nilai turunan (bagian 16): total, laba bersih, saldo kas, ringkasan per saluran, pertumbuhan, peringatan, dan skor kesiapan modal.
- Label tampilan (nama saluran, nama jenis, format rupiah), `businesses.name`, `businesses.type`, dan `businesses.opening_cash`.
- Isi tabel `daily_hashes`, `reports`, `share_tokens`, dan `audit_logs`.

Nama usaha dan nilai turunan yang tercetak di PDF tetap terlindungi oleh `fileHash`, bukan oleh `dataHash`.

### 3.1 Normalisasi transaksi
Hanya transaksi `confirmed` pada periode itu, masing-masing dibentuk menjadi transaksi kanonis (3.0). `trx_date` dan `created_at` mengikuti BR-05 (`created_at` selalu diisi server).

### 3.2 Hash harian (berantai)
Untuk setiap tanggal `d` dalam periode, urut dari tanggal 1 sampai tanggal terakhir bulan itu (termasuk hari tanpa transaksi):
1. Ambil transaksi dengan `trx_date = d`, urutkan menurut `created_at` naik, lalu `id` naik.
2. `dayCanon = canonicalJson({ d: "YYYY-MM-DD", t: [transaksi kanonis 3.0] })` (hari kanonis 3.0; urutan kunci `d` lalu `t`, tanpa spasi).
3. `prev` = `"GENESIS|<businessId>|<period>"` untuk hari pertama; selain itu hash harian sebelumnya.
4. `dailyHash[d] = sha256(prev + "|" + dayCanon)`.

### 3.3 dataHash bulanan
```
dataHash = sha256(businessId + "|" + period + "|" + dailyHash[1] + "|" + ... + "|" + dailyHash[N])
```

**Periode belum berakhir (segel lewat `ALLOW_SEAL_CURRENT_PERIOD=true`).** Jika periode disegel sebelum hari terakhirnya, tanggal cakupan `U` (tanggal hari segel menurut Asia/Jakarta, format `YYYY-MM-DD`) disimpan di `reports.covered_until` dan ikut di-hash. Rantai harian hanya sampai `U`, lalu ditambah penanda:
```
dataHash = sha256(businessId + "|" + period + "|" + dailyHash[1] + "|" + ... + "|" + dailyHash[U] + "|UNTIL|" + U)
```
Segel periode penuh tidak pernah memuat `UNTIL`, sehingga kedua bentuk tidak bisa tertukar. Verifikasi menghitung ulang dengan `covered_until` dari baris `reports`; mengubah tanggal itu di database membuat pemeriksaan data "tidak cocok". Hari setelah `U` tidak mungkin berisi transaksi: BR-05 melarang tanggal di masa depan, dan setelah segel periodenya terkunci.

### 3.4 fileHash
`fileHash = sha256(byte file PDF final)`. Dihitung dari byte yang disimpan di Storage. Di browser pakai `crypto.subtle.digest("SHA-256", arrayBuffer)`.

### 3.5 Yang dikirim ke blockchain
Hash heksadesimal 64 karakter diubah menjadi `bytes32` dengan awalan `0x`. Ada dua mode, dipilih lewat `SEAL_MODE` (default `contract`) dan dicatat di `reports.seal_mode`:

- **Mode `contract` (utama):** panggil `seal(docId, dataHash, fileHash)` pada kontrak `TeraRegistry` (bagian 14) dari wallet `PLATFORM_ADDRESS` (owner kontrak). Tunggu receipt berstatus sukses, simpan `tx_hash`.
- **Mode `tx-data` (cadangan):** satu transaksi Sepolia dari `PLATFORM_ADDRESS` ke `PLATFORM_ADDRESS` (nol ETH) dengan `data` = `0x` + `dataHash` + `fileHash` (64 byte). Simpan `tx_hash`.

Kedua mode menyimpan hash yang sama persis; verifikasi memilih cara baca berdasarkan `reports.seal_mode`.

Nonce pengiriman dari wallet platform (versi MVP, diperbarui 7 Des 2026): pengiriman segel diserialkan dengan kunci advisory Postgres `pg_advisory_xact_lock` (kunci tetap `tera:seal:send`) di dalam satu transaksi database pada koneksinya sendiri, dipegang dari pengambilan nonce sampai `tx_hash` diterima node. Hanya kunci tingkat transaksi yang dipakai (bukan `pg_advisory_lock` sesi), sehingga cocok dengan pooler Supabase mode transaksi (port 6543); kunci lepas otomatis saat transaksinya selesai. Kunci ini butuh koneksi Postgres langsung (`DATABASE_URL`, hanya server), bukan `supabase-js`. Di dalam kunci, nonce diambil lewat `getTransactionCount(PLATFORM_ADDRESS, "pending")` tepat sebelum mengirim. Jika node tetap menolak karena nonce bentrok (`nonce too low` atau `replacement transaction underpriced`, misalnya karena transaksi dikirim dari luar Tera), ambil nonce baru dengan cara yang sama dan coba kirim ulang **satu kali**. Jika masih ditolak, perlakukan sebagai transaksi tidak terkirim (bagian 5 langkah 12).

Batas gas (`gas`) setiap transaksi segel **WAJIB** diambil dari estimasi node Sepolia tepat sebelum mengirim (`publicClient.estimateContractGas` untuk mode `contract`, `estimateGas` untuk mode `tx-data`), lalu ditambah margin dari env `SEAL_GAS_MARGIN_PERCENT` (bilangan bulat, default `20`): `gas = estimate * (100n + margin) / 100n`. Dilarang memakai angka gas tetap atau angka dari tes lokal. Data ukur 7 Des 2026: `seal` memakai 352.915 gas di Sepolia, sedangkan tes lokal Foundry hanya sekitar 90 ribu; deploy memakai 2.548.497 gas. Penyebabnya: Sepolia sudah memakai repricing gas Glamsterdam (EIP-8037), sementara EVM lokal Foundry 1.5.1 belum, sehingga estimasi lokal terlalu rendah. Jika estimasi node gagal karena revert (misalnya `AlreadySealed`), jangan kirim transaksi; tangani seperti revert pada bagian 5 langkah 10.

Pengiriman tidak dianggap gagal hanya karena receipt belum datang. `tx_hash` disimpan sebelum menunggu receipt, dan timeout ditangani dengan memeriksa chain, bukan dengan rollback (bagian 5 langkah 10 dan 5.2). Pada mode `contract`, revert `AlreadySealed` diperiksa dengan `getSeal`: hash sama persis berarti sukses (idempoten).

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
- Seluruh vektor uji dan tes perubahan satu karakter di 11.1, termasuk `dataHash` tahunan (3.8).

### 3.8 dataHash tahunan
```
annualDataHash = sha256(canonicalJson({
  business_id: "<uuid huruf kecil>",
  months: [ { data_hash: "<64 heks>", period: "YYYY-MM" }, ... ],
  covered_until: "YYYY-MM-DD" atau null,
  summary: { net_profit, total_in, total_out, total_prive, transaction_count },
  year: "YYYY"
}))
```
- `covered_until`: `null` jika tahun sudah berakhir. Jika segel dibuat sebelum tahun berakhir (lewat `ALLOW_SEAL_CURRENT_PERIOD=true`), isinya tanggal hari segel menurut Asia/Jakarta. Nilai ini disimpan di `reports.covered_until` dan ikut di-hash, sehingga tidak bisa diubah tanpa membuat verifikasi "tidak cocok". Laporan bulanan yang dicakup memakai `covered_until` miliknya masing-masing (3.3).
- `months`: satu entri untuk setiap laporan bulanan berstatus `sealed` pada tahun itu, diurutkan menurut `period` naik. Bulan tanpa transaksi `confirmed` tidak punya laporan dan tidak dimasukkan.
- `data_hash` setiap bulan dihitung ulang dari database (3.1 sampai 3.3) dan harus sama dengan `reports.data_hash` bulan itu. Jika berbeda, segel ditolak dengan kode `ANNUAL_DATA_MISMATCH`.
- `summary` adalah bilangan bulat yang dihitung dari transaksi `confirmed` pada bulan-bulan di `months`, dengan rumus 16.1: `total_in`, `total_out`, `total_prive`, `net_profit = total_in - total_out` (boleh negatif), dan `transaction_count`.
- Laporan tahunan punya `fileHash` sendiri dari PDF tahunan (5.4) dan `docId` baru dengan format yang sama (`^TERA-[A-Z0-9]{8}$`).

## 4. Skema data (Supabase, Postgres)

```sql
create table businesses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  type text,
  opening_cash bigint not null default 0 check (opening_cash >= 0 and opening_cash <= 1000000000000),  -- saldo kas awal sebelum transaksi pertama (16.2); tidak di-hash
  created_at timestamptz not null default now()
);

create table periods (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  period text not null check (period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),  -- [0-9], bukan \d: hanya digit ASCII (4.1)
  status text not null default 'open' check (status in ('open','sealed')),
  sealed_at timestamptz,
  unique (business_id, period)
);

create table transactions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  period text not null,
  trx_date date not null,
  type text not null check (type in ('in','out','prive')),
  channel text not null default 'cash' check (channel in ('cash','qris','transfer')),
  item text not null,
  quantity int check (quantity is null or quantity >= 1),
  amount bigint not null check (amount >= 0 and amount <= 1000000000000),  -- batas atas agar aman sebagai bilangan bulat JavaScript (3.0)
  source text not null default 'manual' check (source in ('manual','voice','sample')),  -- 'sample' hanya dari skrip seed (BR-12, 4.1)
  status text not null default 'confirmed' check (status in ('draft','confirmed')),
  corrects_id uuid references transactions(id),
  note text,
  created_at timestamptz(3) not null default now()  -- presisi milidetik, sama dengan format kanonis (3.0)
);
create index on transactions (business_id, period, trx_date);

create table reports (
  id uuid primary key default gen_random_uuid(),
  doc_id text not null unique check (doc_id ~ '^TERA-[A-Z0-9]{8}$'),
  business_id uuid not null references businesses(id) on delete cascade,
  kind text not null default 'monthly' check (kind in ('monthly','annual')),
  period text not null,                 -- 'YYYY-MM' untuk monthly, 'YYYY' untuk annual
  constraint reports_kind_period_check check ((kind = 'monthly' and period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$') or (kind = 'annual' and period ~ '^[0-9]{4}$')),
  covered_until date,                   -- null = periode/tahun penuh; diisi tanggal segel bila disegel sebelum berakhir (ALLOW_SEAL_CURRENT_PERIOD); ikut di-hash (3.3, 3.8)
  data_hash text,                       -- kosong hanya selama pending, sebelum hash dihitung (bagian 5 langkah 8; migrasi 0007)
  file_hash text,                       -- diisi bersama data_hash dan file_path
  file_path text,
  tx_hash text,                         -- disimpan segera setelah dikirim, sebelum menunggu receipt (bagian 5 langkah 9); diganti saat kirim ulang (5.2)
  submitted_at timestamptz not null default now(),  -- waktu transaksi terakhir dikirim, dasar batas waktu kirim ulang (5.2); disetujui 6 Des 2026
  seal_mode text not null default 'contract' check (seal_mode in ('contract','tx-data')),
  status text not null default 'pending' check (status in ('pending','sealed')),  -- pending = menunggu konfirmasi
  sealed_at timestamptz,                 -- diisi saat status menjadi 'sealed'
  unique (business_id, period),
  check (status = 'pending' or (tx_hash is not null and data_hash is not null and file_hash is not null and file_path is not null)),
  check (tx_hash is null or (data_hash is not null and file_hash is not null and file_path is not null)),
  check ((data_hash is null) = (file_hash is null) and (data_hash is null) = (file_path is null))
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
  action text not null,       -- trx_create | trx_update | trx_delete | trx_confirm | period_seal | year_seal | token_create | token_revoke
  entity text not null,
  entity_id text,
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now()
);
```

### 4.1 Aturan penguncian di database
- Trigger pada `transactions`: tolak `insert/update/delete` jika `periods.status = 'sealed'` untuk `(business_id, period)` (kecuali koreksi pada periode `open`), atau jika ada baris `reports` berstatus `pending` untuk `(business_id, period)` (data sedang menunggu konfirmasi segel dan tidak boleh berubah).
- Trigger pada `transactions`: tolak `insert` atau `update` yang membuat `source = 'sample'` kecuali dari service role (skrip seed, BR-12).
- Trigger pada `audit_logs`: tolak `update` dan `delete`.
- Tabel `reports` dan `daily_hashes` ditulis hanya oleh server (service role).
- Penulisan transaksi dan pembuatan baris `reports` bulanan `pending` diserialkan per `(business_id, period)` dengan kunci advisory tingkat transaksi (migrasi `0007`, 7 Des 2026): setiap penulisan transaksi mengambil kunci itu dalam mode bersama (di `tera_assert_period_writable`, yang kini `VOLATILE` agar pemeriksaannya memakai snapshot baru setelah kunci didapat), dan insert baris `pending` mengambilnya dalam mode eksklusif (trigger `tera_reports_pending_lock`). Akibatnya insert `pending` menunggu penulisan yang sedang berjalan selesai, dan semua penulisan sesudahnya melihat baris `pending` lalu ditolak `TERA_PERIOD_PENDING`. Service role butuh EXECUTE pada `tera_period_lock_key` (migrasi `0008`).
- Rincian penerapan (migrasi `supabase/migrations/0002_triggers.sql`, 7 Des 2026):
  - `created_at` transaksi selalu diisi jam server untuk klien; nilai dari klien diabaikan, dan `created_at` tidak bisa diubah sesudahnya. Hanya service role (skrip seed) yang boleh mengisinya.
  - `source` tidak bisa diubah oleh klien setelah transaksi dibuat.
  - Periode `sealed` tidak bisa dibuka kembali atau dihapus.
  - `audit_logs` untuk `trx_*` dan `token_*` ditulis otomatis oleh trigger (SECURITY DEFINER), sehingga klien tidak punya hak `insert` ke `audit_logs`. `period_seal` dan `year_seal` ditulis server saat segel.
  - Satu-satunya cara baris terkunci (`audit_logs`, transaksi di periode tersegel, periode tersegel) terhapus adalah penghapusan usaha secara keseluruhan oleh service role (cascade). Klien tidak punya hak menghapus usaha.
  - Format `period` di `periods`, `transactions`, `daily_hashes`, dan `reports` dicek dengan `[0-9]`, bukan `\d` (migrasi `0006`, 7 Des 2026). Database memakai locale ICU; di sana `\d` juga cocok dengan digit Unicode lain (lebar penuh `２０２６-01`, Arab-Indic `٢٠٢٦-01`), yang akan merusak data kanonis (3.0). Migrasi berikutnya tidak boleh memakai `\d`, `\w`, `\s`, atau kelas `[[:...:]]` di cek data.
  - Batas `amount` mengikuti 3.0: `0 <= amount <= 1000000000000`. Nol diterima; negatif dan di atas 1 triliun ditolak.
  - Fungsi pembantu `tera_assert_period_writable` (SECURITY DEFINER) harus bisa dipanggil `authenticated` karena trigger transaksi berjalan sebagai klien, sehingga fungsi itu juga terjangkau sebagai RPC. Sejak `0006`, pengguna yang masuk (`auth.uid()` terisi) tetapi bukan pemilik usaha tidak mendapat jawaban apa pun (fungsi selesai tanpa galat), jadi status segel usaha lain tidak bocor. Penulisan ke usaha lain tetap ditolak RLS. Service role dan pemilik database tetap mendapat pemeriksaan penuh.
  - Fungsi trigger audit (SECURITY DEFINER) tidak punya hak EXECUTE untuk role mana pun selain pemiliknya (`0005`); PostgreSQL tidak memeriksa EXECUTE saat trigger berjalan.
  - Kode galat diawali `TERA_...` (`TERA_PERIOD_SEALED`, `TERA_PERIOD_PENDING`, `TERA_SAMPLE_FORBIDDEN`, `TERA_SOURCE_LOCKED`, `TERA_BAD_CORRECTION`, `TERA_AUDIT_APPEND_ONLY`, `TERA_IMMUTABLE`) agar API dapat memetakannya ke pesan ramah.

### 4.2 Row Level Security
- Aktifkan RLS di semua tabel di atas.
- `businesses`: pemilik hanya melihat baris dengan `owner_id = auth.uid()`.
- Tabel lain: izinkan akses jika `business_id` milik `auth.uid()` (lewat subquery ke `businesses`).
- Halaman publik `/v/[docId]` membaca lewat route handler server (service role) dan hanya mengembalikan field yang diizinkan (BR-07), tidak lewat klien Supabase di browser.

## 5. Alur segel (`POST /api/reports/[period]/seal`)
Urutan wajib (diperbarui 7 Des 2026: baris `pending` dibuat sebelum transaksi dikirim, migrasi `0007`):
1. Verifikasi pengguna dan kepemilikan usaha; periode `open`; ada transaksi `confirmed`; periode memenuhi BR-09.
2. Kunci pengerjaan (cegah penyegelan ganda): ambil kunci advisory `pg_advisory_xact_lock` untuk `(business_id, period)` dan pegang sampai permintaan selesai. Unique `(business_id, period)` pada `reports` tetap menjadi pengaman terakhir. Jika sudah ada laporan `pending`, jalankan rekonsiliasi (5.2) alih-alih segel baru.
3. Buat `docId` (format dan generator di bagian 1). Tolak dan buat ulang bila sudah ada di `reports` atau, pada mode `contract`, `getSeal(docId)` sudah tercatat.
4. Sisipkan baris `reports` dengan `status = 'pending'`, `doc_id`, `kind`, `period`, `covered_until`, `seal_mode`, `submitted_at`, sedangkan `data_hash`, `file_hash`, `file_path`, dan `tx_hash` masih kosong. Insert ini menunggu penulisan transaksi yang sedang berjalan pada periode itu (4.1), lalu langsung mengunci periode: sejak baris ini ada, transaksi periode itu tidak bisa diubah. Jika insert bentrok pada `doc_id`, ulangi dari langkah 3.
5. Hitung hash harian dan `dataHash` (bagian 3) dari data terkini; simpan `daily_hashes`. Jika periode belum berakhir (hanya mungkin dengan `ALLOW_SEAL_CURRENT_PERIOD=true`), isi `covered_until` dan pakai bentuk `UNTIL` di 3.3.
6. Buat PDF final (bagian 5.1) berisi `docId`, QR, dan `dataHash` tercetak; hitung `fileHash` dari byte PDF.
7. Verifikasi data tidak berubah: hitung ulang `dataHash` dari database. Jika berbeda, gagal dengan `SEAL_DATA_CHANGED` (langkah 12) tanpa mengirim apa pun.
8. Unggah PDF ke Storage (bucket privat `reports`), lalu simpan `data_hash`, `file_hash`, dan `file_path` di baris `pending`. PDF **wajib sudah dibuat dan tersimpan sebelum transaksi dikirim** (langkah 9). Baris `pending` kini memuat semua yang dibutuhkan rekonsiliasi (5.2) untuk menuntaskan segel tanpa membuat ulang apa pun.
9. Kirim transaksi ke Sepolia sesuai `SEAL_MODE` (3.5). Begitu `tx_hash` diperoleh dan **sebelum menunggu receipt**, simpan `tx_hash` dan `submitted_at` di baris `pending`. Jika transaksi tidak terkirim sama sekali (tidak ada `tx_hash`), lanjut ke langkah 12. Jika `tx_hash` gagal disimpan, biarkan baris `pending`; rekonsiliasi menemukan segel lewat `getSeal(docId)` dan log `Sealed` (5.2).
10. Tunggu receipt dengan batas waktu `SEAL_RECEIPT_TIMEOUT_SECONDS`. Hasilnya:
   - **Receipt sukses:** lanjut ke langkah 11.
   - **Timeout atau galat RPC:** jangan rollback. Pada mode `contract`, panggil `getSeal(docId)`. Jika `sealedAt != 0` dan `dataHash` serta `fileHash` sama persis dengan yang dikirim, perlakukan sebagai sukses dan lanjut ke langkah 11. Jika belum ada (`sealedAt = 0`), biarkan laporan `pending`, kembalikan pesan ramah "Segel sedang menunggu konfirmasi jaringan", dan selesaikan lewat rekonsiliasi (5.2). Pada mode `tx-data`, lakukan hal yang sama dengan `getTransactionReceipt(tx_hash)`.
   - **Revert `AlreadySealed` (mode `contract`):** panggil `getSeal(docId)`. Jika `dataHash` dan `fileHash` sama persis dengan yang dikirim, perlakukan sebagai sukses (idempoten, misalnya pengiriman ulang dari percobaan sebelumnya) dan lanjut ke langkah 11; `tx_hash` diambil dari log `Sealed` milik `docId` itu. Jika berbeda, itu konflik sungguhan: hentikan, catat galat di log server dengan `docId` dan kedua pasang hash, kembalikan galat `SEAL_CONFLICT`, lalu bersihkan seperti langkah 12. Jangan pernah mencoba ulang dengan `docId` yang sama.
   - **Revert lain:** lanjut ke langkah 12.
11. Dalam satu transaksi database: ubah `reports.status = 'sealed'` dan isi `sealed_at`, ubah `periods.status = 'sealed'` dan `sealed_at`, tulis `audit_logs` (`period_seal`).
12. Gagal pasti (gagal sebelum mengirim, transaksi tidak terkirim, revert selain `AlreadySealed` yang cocok, atau konflik): hapus baris `reports` yang `pending`, hapus file yang sudah diunggah, jangan kunci periode, tampilkan galat ramah. Pengguna boleh mencoba lagi; percobaan baru setelah gagal pasti selalu memakai `docId` baru. Pengecualian: kirim ulang transaksi yang tidak pernah ter-mine (5.2 langkah 5) memakai `docId` yang sama. Karena kegagalan sebelum langkah 9 tidak pernah mengirim apa pun, tidak ada catatan on-chain yatim untuk `docId` yang dibuang.

**Batas durasi fungsi Vercel.** Satu permintaan segel menunggu receipt paling lama `SEAL_RECEIPT_TIMEOUT_SECONDS` (bawaan 60, maksimum 240). Route segel memakai `maxDuration = 300` detik (batas bawaan Vercel saat ini), sehingga masih ada ruang untuk kunci, PDF, unggah, dan pekerjaan database. Jika `maxDuration` atau paket Vercel diturunkan, `SEAL_RECEIPT_TIMEOUT_SECONDS` wajib jauh di bawahnya (sisakan minimal 60 detik); jika fungsi dihentikan saat menunggu, laporan tetap `pending` dan diselesaikan oleh rekonsiliasi (5.2), bukan hilang.

Invarian: tidak ada periode `sealed` tanpa `tx_hash` dan tanpa seal on-chain yang hash-nya sama persis. Selama laporan `pending`, periode tidak boleh diubah (4.1) dan tidak boleh disegel ulang (unique `(business_id, period)` pada `reports`).

### 5.1 Isi PDF
- Header: nama usaha, periode, `docId`. Jika `covered_until` terisi, tulis di bawah periode: "Periode sampai tanggal <covered_until>" (format tanggal Indonesia, misalnya "7 Desember 2026"). Jika laporan memuat transaksi `source = 'sample'`, setiap halaman diberi tulisan "DATA CONTOH" di header (BR-12).
- Ringkasan: total pemasukan, total pengeluaran, prive, laba bersih, saldo kas awal dan akhir periode, serta pertumbuhan dibanding bulan sebelumnya (rumus bagian 16; nilai yang tercetak dibekukan oleh `fileHash`).
- Ringkasan per saluran pembayaran (16.3).
- Tabel total per hari (pemasukan, pengeluaran, laba).
- Lampiran: rincian seluruh transaksi urut tanggal.
- Kolom bukti: `dataHash`, tanggal segel, tulisan "Verifikasi di: `APP_BASE_URL/v/<docId>`", QR menuju URL itu.
- Catatan kecil: "Tera membuktikan dokumen ini tidak berubah sejak disegel; bukan jaminan kebenaran data awal."
- `fileHash` dan `tx_hash` TIDAK dicetak di dalam PDF (fileHash tidak bisa ada di dalam filenya sendiri; tx_hash ditampilkan di halaman verifikasi).

### 5.2 Rekonsiliasi laporan `pending`
Dijalankan saat pengguna membuka halaman laporan atau memanggil ulang `POST /api/reports/[period]/seal` untuk periode yang punya laporan `pending`. Rekonsiliasi otomatis tidak mengirim transaksi baru; kirim ulang hanya lewat aksi pengguna di langkah 5.
0. Baris `pending` tanpa `data_hash` (proses berhenti sebelum langkah 8): belum ada yang pernah dikirim, jadi baris dihapus (langkah 12) dan segel baru boleh dimulai. Baris dengan hash tetapi tanpa `tx_hash` (proses berhenti tepat setelah mengirim): pada mode `contract` periksa `getSeal(docId)`; sama persis berarti sukses, `tx_hash` diambil dari log `Sealed`, lalu jalankan langkah 11. Selain itu tetap `pending`, dan setelah `SEAL_PENDING_TIMEOUT_MINUTES` tampilkan aksi kirim ulang (langkah 5). Pemeriksaan ini aman karena rekonsiliasi berjalan di bawah kunci periode, sehingga baris yang terlihat tidak sedang dipakai permintaan lain.
1. `getTransactionReceipt(tx_hash)`.
2. Belum ada receipt: tetap `pending`.
3. Receipt sukses: pada mode `contract`, pastikan `getSeal(docId)` mengembalikan hash yang sama persis, lalu jalankan langkah 11. Pada mode `tx-data`, pastikan `from` dan `input` sesuai (3.6), lalu jalankan langkah 11.
4. Receipt revert: pada mode `contract`, periksa `getSeal(docId)` seperti cabang `AlreadySealed` di langkah 10 (sama persis = sukses, lanjut langkah 11; berbeda atau kosong = langkah 12). Pada mode `tx-data`, jalankan langkah 12.
5. **Transaksi tidak pernah ter-mine.** Jika belum ada receipt, `getTransaction(tx_hash)` tidak menemukan transaksinya (sudah hilang dari mempool), dan `now() - submitted_at` sudah melewati `SEAL_PENDING_TIMEOUT_MINUTES` (default 30 menit, bisa diatur lewat variabel lingkungan), pada mode `contract` periksa `getSeal(docId)` dulu: jika sudah cocok, jalankan langkah 11 (`tx_hash` dari log `Sealed`). Jika belum, tampilkan aksi "Batalkan dan kirim ulang" kepada pemilik. Aksi ini:
   - membatalkan percobaan transaksi lama (tidak menghapus baris `reports`, tidak menghapus PDF, periode tetap terkunci);
   - mengirim ulang `seal(doc_id, data_hash, file_hash)` dengan `docId`, hash, dan PDF yang sama dari baris `pending` (tidak membuat ulang PDF atau `docId`), dengan aturan nonce di 3.5;
   - mengganti `tx_hash` dan `submitted_at`, lalu kembali ke langkah 10.

   Aksi ini dipanggil lewat route segel yang sama dengan isi `{ "resend": true }` (bagian 7). Server menjalankan rekonsiliasi dulu dan menolak dengan `RESEND_NOT_ALLOWED` bila syarat di atas belum terpenuhi.

   Ini aman (idempoten): jika transaksi lama ternyata ikut ter-mine, salah satu transaksi akan revert `AlreadySealed` dengan hash yang sama, dan itu dianggap sukses. Pada mode `tx-data`, transaksi lama yang ikut ter-mine hanya menjadi catatan ganda dengan data yang sama; verifikasi memakai `tx_hash` yang tersimpan.

### 5.3 Segel laporan tahunan (`POST /api/reports/annual/[year]/seal`)
Memakai urutan bagian 5 langkah 1 sampai 12, kontrak yang sama, dan `docId` baru. Perbedaannya:
1. Langkah 1: periksa BR-11 (bukan BR-09). Jika gagal, tolak dengan `ANNUAL_NOT_READY` dan daftar bulan yang belum disegel.
2. Langkah 5: hitung `dataHash` tahunan (3.8), termasuk `covered_until` bila tahun belum berakhir. Tidak menulis `daily_hashes`.
3. Langkah 6: buat PDF tahunan (5.4).
4. Langkah 4: baris `reports` dengan `kind = 'annual'` dan `period = 'YYYY'`. Unique `(business_id, period)` mencegah dua laporan tahunan untuk tahun yang sama.
5. Langkah 11: ubah `reports.status = 'sealed'` dan `sealed_at`, lalu tulis `audit_logs` dengan aksi `year_seal`. Tabel `periods` tidak diubah, karena semua bulan yang dicakup sudah terkunci.
6. Rekonsiliasi `pending` (5.2) berlaku sama.

### 5.4 Isi PDF tahunan
- Header: nama usaha, tahun, `docId`, dan label "DATA CONTOH" bila ada transaksi `sample`. Jika `covered_until` terisi, tulis "Periode sampai tanggal <covered_until>" di bawah tahun.
- Ringkasan tahunan: `total_in`, `total_out`, `total_prive`, `net_profit`, saldo kas awal dan akhir tahun.
- Tabel per bulan: pemasukan, pengeluaran, prive, laba bersih, dan pertumbuhan bulan ke bulan (16.4), ditambah grafik 12 bulan.
- Ringkasan per saluran untuk satu tahun (16.3).
- Daftar laporan bulanan yang dicakup: periode, `docId` bulanan, dan `dataHash` bulanan.
- Kolom bukti dan catatan sama dengan 5.1 (`dataHash` tahunan, tanggal segel, URL verifikasi, QR). `fileHash` dan `tx_hash` tidak dicetak.

## 6. Alur verifikasi
### 6.1 Halaman publik `/v/[docId]` (server component)
Diperbarui 7 Des 2026 (Tahap 7): cakupan publik sengaja sempit demi privasi (keputusan di bagian 13).
1. Validasi format `docId` dengan `^TERA-[A-Z0-9]{8}$` (tanpa mengubah huruf atau memangkas spasi). Format salah dan `docId` yang tidak ada di `reports` memberi jawaban yang sama persis: "Dokumen tidak ditemukan" (penyebabnya tidak dibedakan). Berstatus `pending`: tampilkan "Belum selesai disegel" tanpa hasil blockchain.
   Kontrak meng-hash `docId` sebagai byte mentah tanpa normalisasi, jadi `getSeal` selalu dipanggil dengan nilai `doc_id` dari baris `reports`, bukan dari URL atau input pengguna.
2. Data dibaca di server (service role hanya di server). Baca dari blockchain sesuai `reports.seal_mode` (3.6) dengan validasi sumber (alamat kontrak dari `TERA_CONTRACT_ADDRESS` atau `from` = `PLATFORM_ADDRESS`). Pembaca tidak memuat `PLATFORM_PRIVATE_KEY`.
3. **Pencocokan dengan blockchain:** bandingkan `data_hash` dan `file_hash` yang tersimpan di `reports` dengan `dataHash` dan `fileHash` on-chain. Status akhir:
   - "Tersegel dan cocok dengan blockchain" (keduanya sama persis);
   - "Tersegel tetapi TIDAK cocok dengan blockchain" (berbeda, atau blockchain tidak punya catatan); ditampilkan jelas berikut hash on-chain;
   - "Belum selesai disegel" (`pending`);
   - "Dokumen tidak ditemukan";
   - "Belum bisa diperiksa" bila database atau blockchain tidak terjangkau, agar gangguan jaringan tidak tampil sebagai "tidak cocok".
4. Tampilkan **hanya**: `docId`, jenis laporan (bulanan atau tahunan), label periode atau tahun (dan "Periode sampai tanggal ..." bila `covered_until` terisi), status, waktu segel, `dataHash`, `fileHash`, `tx_hash` dengan tautan Sepolia Etherscan (`https://sepolia.etherscan.io/tx/<tx_hash>`), dan alamat kontrak (mode `contract`). Nama usaha, ringkasan angka, total per hari, rincian transaksi, dan data pribadi **tidak** ditampilkan. Field yang diizinkan didaftar di `PUBLIC_KEYS` (`lib/verify/service.ts`).
5. Tampilkan komponen **Cek file PDF** (6.2) bila laporan tersegel.
6. Tampilkan catatan jujur: segel membuktikan data dan dokumen tidak berubah sejak disegel, bukan kebenaran atau kelengkapan data awal.
7. **Pemeriksaan data (hitung ulang `dataHash` dari database)** tidak dilakukan di halaman publik. Pemeriksaan ini hanya untuk pemilik lewat tombol "Periksa data" di halaman laporan (`GET /api/reports/[period]/verify-data`, bagian 7): server menghitung ulang `dataHash` bulanan dari transaksi `confirmed` (3.1 sampai 3.3, dengan `covered_until` laporan itu) dan membandingkannya dengan on-chain dan `reports.data_hash`. Hasil: "Data cocok" atau "Data berbeda dari yang disegel". Laporan tahunan belum didukung.
8. Token akses (`?t=<token>`) untuk rincian transaksi tetap rencana fitur tambahan (bagian 10.2); belum diterapkan.
9. Endpoint publik dibatasi lajunya per IP (30 permintaan per menit) dan hasil baca blockchain untuk dokumen tersegel di-cache 60 detik. Keduanya disimpan di memori per instance server (bukan global). Galat mentah tidak pernah dikirim ke pengguna dan rahasia tidak masuk log.

### 6.2 Cek file PDF (komponen klien)
1. Penerima laporan memilih file `.pdf` di halaman `/v/[docId]`.
2. Browser membaca `arrayBuffer`, menghitung SHA-256 dengan Web Crypto lewat `lib/hash`. **File tidak dikirim ke server.**
3. Bandingkan dengan `fileHash` on-chain (diberikan halaman, bukan salinan database). Hasil: "PDF asli dan tidak berubah sejak disegel" atau "PDF berbeda dari yang disegel". File yang bukan PDF atau lebih dari 10 MB ditolak dengan pesan ramah.
4. Tabel gabungan data x file tidak ditampilkan di halaman publik, karena pemeriksaan data hanya untuk pemilik (6.1 langkah 7).
5. Catatan di UI: pemeriksaan file hanya untuk PDF digital asli; hasil cetak atau PDF yang disimpan ulang akan menghasilkan hash berbeda.

## 7. API (route handler)
Semua input divalidasi dengan `zod`. Respons galat: `{ error: { code, message } }` dengan pesan Bahasa Indonesia yang ramah.

| Metode dan path | Fungsi | Auth |
|---|---|---|
| `POST /api/transactions` | Tambah transaksi (`trx_date`, `type` in/out/prive, `channel`, `item`, `quantity?`, `amount`, `note?`, `source` manual/voice; `sample` ditolak) | Pemilik |
| `GET /api/transactions?period=&type=&from=&to=` | Daftar transaksi | Pemilik |
| `PATCH /api/transactions/[id]` | Ubah transaksi (hanya periode `open`) | Pemilik |
| `DELETE /api/transactions/[id]` | Hapus (hanya periode `open`) | Pemilik |
| `POST /api/transactions/[id]/confirm` | Ubah `draft` menjadi `confirmed` | Pemilik |
| `GET /api/dashboard?period=` | Rekap harian dan bulanan, laba bersih, saldo kas, ringkasan per saluran, pertumbuhan bulan ke bulan, peringatan, data grafik (bagian 16) | Pemilik |
| `POST /api/reports/[period]/seal` | Proses segel laporan bulanan (bagian 5). Isi opsional `{ "resend": true }` = aksi "Batalkan dan kirim ulang" (5.2 langkah 5). Respons `200` (`sealed`), `202` (`pending`, dengan `canResend` dan pesan), atau galat | Pemilik |
| `POST /api/reports/annual/[year]/seal` | Proses segel laporan tahunan (5.3); isi opsional sama | Pemilik |
| `GET /api/reports` | Daftar laporan tersegel | Pemilik |
| `GET /api/reports/[id]/download` | Unduh PDF tersimpan (tanda tangan URL singkat) | Pemilik |
| `GET /api/reports/[period]/verify-data` | Pemeriksaan data oleh pemilik (6.1 langkah 7): hitung ulang `dataHash` bulanan dari database dan bandingkan dengan blockchain. Respons `{ status: match \| mismatch \| pending \| not-sealed \| unavailable, docId?, recomputed?, onChain? }`. Bulanan saja | Pemilik (Bearer) |
| `GET /api/verify/[docId]` | Data verifikasi publik, hanya field di `PUBLIC_KEYS` (6.1). `200` untuk cocok, tidak cocok, dan pending; `404` seragam untuk tidak ditemukan dan format salah; `503` bila belum bisa diperiksa; `429` bila melewati batas laju | Publik |
| `POST /api/share-tokens` | Buat token akses (`reportId`, `ttlDays`, default 7) | Pemilik |
| `DELETE /api/share-tokens/[id]` | Cabut token | Pemilik |
| `POST /api/voice/parse` | Parse kalimat jadi draf transaksi | Pemilik |
| `GET /api/readiness` | Skor kesiapan modal | Pemilik |

Catatan auth: route pemilik menerima `Authorization: Bearer <access token Supabase>`. Token selalu divalidasi di server lewat `supabase.auth.getUser(token)`; isi token tidak pernah dipercaya sendiri. Usaha yang diproses selalu usaha milik pengguna itu (dicari dari `owner_id`), tidak pernah dari input permintaan; isi permintaan divalidasi `zod` secara ketat (kunci lain ditolak).

Catatan: token akses dibuat acak minimal 32 byte (base64url). Hanya `sha256(token)` disimpan. Token mentah ditampilkan sekali saat dibuat.

## 8. Halaman
| Rute | Isi |
|---|---|
| `/` | Landing page publik (bagian 15) |
| `/login` | Daftar dan masuk, lalu diarahkan ke `/dashboard` |
| `/dashboard` | Rekap harian dan bulanan, laba bersih, saldo kas, ringkasan per saluran, pertumbuhan bulan ke bulan, peringatan, grafik, skor kesiapan modal |
| `/transactions` | Catat (form cepat dengan jenis masuk/keluar/prive dan saluran, tombol suara), buku kas, filter, draf menunggu konfirmasi |
| `/reports` | Daftar periode dan tahun, pratinjau, tombol Segel (bulanan dan tahunan), daftar laporan tersegel, unduh PDF |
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
Lihat 6.2. Sejak 7 Des 2026 fitur ini termasuk verifikasi inti (dikerjakan bersama halaman `/v/[docId]`), bukan tambahan.

## 11. Pengujian
- Unit: `lib/hash/` (bagian 3.7), `lib/scoring/`, `lib/voice/rule-parser.ts`, generator `docId` (hasil selalu cocok `^TERA-[A-Z0-9]{8}$`, memakai sumber acak kriptografis, bukan `Math.random`), validasi `docId` di halaman verifikasi (menolak awalan lain, huruf kecil, spasi, dan panjang berbeda).
- Integrasi: alur segel (dengan klien blockchain yang di-mock) termasuk skenario: transaksi tidak terkirim (langkah 12), data berubah saat penyegelan (ditolak atau `SEAL_DATA_CHANGED` tanpa catatan on-chain), receipt timeout lalu `getSeal` cocok (sukses) dan belum ada (tetap `pending`), `AlreadySealed` dengan hash sama (sukses idempoten) dan berbeda (`SEAL_CONFLICT`), rekonsiliasi 5.2, kirim ulang setelah `SEAL_PENDING_TIMEOUT_MINUTES` dengan `docId` yang sama (termasuk kasus transaksi lama ikut ter-mine), dan dua segel bersamaan: boleh bentrok nonce sekali (satu coba ulang sesuai 3.5), tetapi keduanya harus akhirnya sukses dengan nonce berbeda; penguncian periode; RLS (usaha A tidak bisa membaca usaha B).
- Manual sebelum rilis: ubah satu angka di database setelah segel, verifikasi harus "tidak cocok"; ubah satu karakter di PDF, unggah, harus "tidak cocok"; PDF asli harus "cocok".
- Unit bagian 16: rumus laba bersih (prive tidak mengurangi laba), saldo kas, jumlah semua saluran sama dengan total periode, pertumbuhan (termasuk "belum ada pembanding" untuk bulan pertama dan pembanding 0, serta pembulatan persen), dan kedua peringatan tepat di ambang, di bawah ambang, dan di atas ambang.
- Integrasi laporan tahunan: ditolak `ANNUAL_NOT_READY` bila ada bulan bertransaksi yang belum disegel atau masih `pending`; ditolak `ANNUAL_DATA_MISMATCH` bila data bulanan berubah; sukses bila semua bulan bertransaksi tersegel.

### 11.1 Vektor uji hash (golden)
Vektor disimpan sebagai file JSON di `lib/hash/` (input kanonis tetap dan hash yang diharapkan). Hash yang diharapkan dihitung sekali saat implementasi pertama, diperiksa manual (string kanonis dicocokkan dengan contoh di 3.0), lalu dibekukan. Setelah itu, tes gagal jika hash berubah.

| ID | Input | Yang dibekukan |
|---|---|---|
| V1 | Satu transaksi, sama dengan contoh di 3.0 | string kanonis persis seperti contoh di 3.0, dan sha256-nya |
| V2 | Satu hari dengan 3 transaksi diberikan dalam urutan acak, dua di antaranya punya `created_at` sama | urutan hasil (`created_at`, lalu `id`), `dayCanon`, dan hash harian |
| V3 | Periode `2026-02` (28 hari), transaksi hanya pada tanggal 2 dan 27 | 28 hash harian (hari kosong ikut dalam rantai) dan `dataHash` |
| V4 | `item` `"  Kopi   Susu Gula Aren "` dan `"Café"` (NFD) | sama persis dengan input yang sudah dinormalkan (`"Kopi Susu Gula Aren"`, `"Café"` NFC) |
| V5 | `quantity` `null`, `note` `"   "`, `corrects_id` `null` | `note` menjadi `null`; hash |
| V6 | Satu hari berisi `in`/`qris`, `out`/`transfer`, `prive`/`cash` | hash harian |
| V7 | `item` dengan tanda kutip, backslash, baris baru, dan emoji: `Kaos "Logo" \ 🎨` + baris baru + `edisi terbatas` (baris baru menjadi spasi karena normalisasi teks; escape karakter kontrol dites terpisah di tes `canonicalJson`) | string kanonis (escape sesuai 3.0) dan hash |
| V8 | Tahunan: 3 bulan dengan `data_hash` dari V3 dan dua nilai tetap, ditambah `summary` | string kanonis tahunan dan `annualDataHash` (3.8) |
| V9 | Konversi `bytes32` | `0x` + 64 heks huruf kecil, panjang 66 |
| V10 | Bolak-balik `created_at`: satu instan disimpan di kolom Postgres `timestamptz(3)`, dibaca lewat Supabase/PostgREST, lalu dikanonkan. Varian teks yang diuji: `2026-11-03 02:15:09.12+00`, `2026-11-03T02:15:09.120+00:00`, `2026-11-03T09:15:09.12+07:00`, serta instan dengan milidetik 0 (`2026-11-03 02:15:09+00`) | semua varian menjadi `"2026-11-03T02:15:09.120Z"` (dan `...09.000Z` untuk milidetik 0), dan hash transaksinya identik. Satu tes integrasi menulis ke database nyata lalu membaca kembali; tes unit memakai varian teks di atas. Masukan tanpa zona waktu dan masukan dengan 4 digit pecahan detik ditolak |
| V11 | Periode `2026-12` disegel sebagian dengan `covered_until` `2026-12-07` | `dataHash` bentuk `UNTIL` (3.3) berbeda dengan bentuk penuh untuk data yang sama |
| V12 | Tahunan V8 dengan `covered_until` `2026-12-07` | `annualDataHash` berbeda dengan V8 (`covered_until` `null`) |

**Nilai beku (dibekukan 7 Des 2026).** Nilai di bawah dihitung oleh `lib/hash/` pertama kali, dicek silang dengan implementasi SHA-256 independen (Python `hashlib`), lalu dibekukan. **Nilai ini tidak boleh berubah**, terutama setelah segel nyata pertama: hash yang berubah berarti laporan yang sudah disegel tidak bisa diverifikasi lagi. Input lengkap setiap vektor ada di `lib/hash/vectors.ts`. Nilai lengkap, termasuk string kanonis dan 28 hash harian V3, ada di `lib/hash/vectors.json`. Jika tes vektor gagal, aturan hash telah berubah: hentikan pekerjaan dan tanyakan, jangan membuat ulang `vectors.json`.

| ID | Nilai | Hash beku |
|---|---|---|
| V1 | sha256 transaksi kanonis | `c6ae57087087237d85a47541dcdc5cf6259944e046feab338d9da412d024a66b` |
| V2 | hash harian 2026-11-01 | `f874b9b38e2d80ff44bd836ad782648051965ebcdc2a8eec13f2b668c0f96b14` |
| V3 | `dataHash` periode 2026-02 | `e2e4c747142d52175c6ae4a107d6e1676d6bf97a52e9157cacc7674f85a07f83` |
| V4a | sha256 transaksi, item `Kopi Susu Gula Aren` | `5feb4070f449d13c0a19a8fb8da3acd3d0deccac5608fe024cc16aa53462ed2a` |
| V4b | sha256 transaksi, item `Café` | `bdca0fbecb9df57fb62962fe01e77d69d7b44840327312b1045cc374e26f7f20` |
| V5 | sha256 transaksi | `68ee53e4c14d42da1c41c6bb03054020728565a6d967de06ab2160c2c60b423f` |
| V6 | hash harian 2026-11-01 | `1234300707fee719b18ad96255c0e894b9b22f6ee6786d2d7e8efc97930cd07e` |
| V7 | sha256 transaksi | `bb5f7ae2b209948b9f9d9df7332379b7ba6818490790c310a30f9f01ccac4197` |
| V8 | `annualDataHash` 2026, `covered_until` null | `bccb2f8fba9afb451d3b1973fe1a16273c4b14b75681345f49633f0c30ea5a38` |
| V9 | `bytes32` dari hash V1 | `0xc6ae57087087237d85a47541dcdc5cf6259944e046feab338d9da412d024a66b` |
| V10 | sha256 transaksi untuk semua varian teks `created_at` (sama dengan V1) | `c6ae57087087237d85a47541dcdc5cf6259944e046feab338d9da412d024a66b` |
| V11 | `dataHash` 2026-12 bentuk `UNTIL` (`covered_until` 2026-12-07) | `b02638ff9ade19831966771b3fe0d82eefb9b1668692eec5662541d182c4bbc4` |
| V11 | `dataHash` 2026-12 bentuk penuh, data sama (pembanding) | `8fa49d5a60e119aec62b59ac61095edded5363e7750b1f8f2a8aeb0776f96b63` |
| V12 | `annualDataHash` 2026, `covered_until` 2026-12-07 | `c870a92556b132223406d26dba213e5cd630b67c491920ba288b4ee5257b2f61` |

Konstanta vektor: `businessId` = `7d1f0c2e-8b3a-4c5d-9e6f-1a2b3c4d5e6f`. String kanonis V10 = `2026-11-03T02:15:09.120Z` (milidetik 0: `2026-11-03T02:15:09.000Z`).

Masukan yang wajib ditolak (tes negatif): `amount` `1.5`, `NaN`, `Infinity`, `-0`, `2^53`; `quantity` `0`; `type` atau `channel` di luar daftar; kunci tambahan atau kunci yang hilang; string dengan surrogate tunggal; `item` kosong setelah normalisasi.

Tes perubahan satu karakter, dibandingkan dengan vektor dasarnya. Setiap perubahan berikut **wajib mengubah** hash: satu huruf `item`, satu huruf `note`, `amount` plus 1, `quantity` plus 1, `type` (`in` ke `prive`), `channel` (`cash` ke `qris`), `source` (`manual` ke `sample`), `created_at` plus 1 milidetik, satu karakter heks pada `id`, `corrects_id` dari `null` ke UUID, transaksi pindah satu hari, satu karakter `businessId`, `period`; untuk tahunan: satu karakter `data_hash` bulanan, satu nilai `summary` plus 1, `year`, dan `covered_until` digeser satu hari (bulanan dan tahunan). Perubahan berikut **tidak boleh mengubah** `dataHash`: nama usaha, `opening_cash`, menambah transaksi `draft`, dan urutan input transaksi.

## 12. Keamanan (ringkas)
- Rahasia hanya di server (lihat CLAUDE.md). Jangan pernah mencatat `PLATFORM_PRIVATE_KEY` di log.
- Validasi semua input di server. Jangan percaya `period`, `business_id`, atau `trx_date` dari klien tanpa pengecekan kepemilikan dan aturan BR-05.
- Endpoint publik dibatasi: hanya field yang diizinkan, tanpa `business_id`, tanpa rincian kecuali token valid. Pertimbangkan pembatasan laju (rate limit) sederhana.
- Unduh PDF memakai URL bertanda tangan singkat dari Storage privat.
- Pesan galat tidak membocorkan detail internal.

## 13. Keputusan terbuka (tanyakan ke Irham, jangan menebak)
- (Disetujui 7 Des 2026, Tahap 7) Cakupan halaman verifikasi publik sengaja sempit demi privasi: hanya hash, status, periode, waktu segel, tautan tx, dan alamat kontrak (6.1). Pemeriksaan data (hitung ulang `dataHash`) hanya untuk pemilik lewat "Periksa data"; penerima laporan mengecek PDF di browser (6.2).
- (Disetujui 7 Des 2026) Status verifikasi kelima "Belum bisa diperiksa" bila database atau blockchain tidak terjangkau.
- (Disetujui 7 Des 2026) Batas laju (30 per menit per IP) dan cache baca blockchain (60 detik) disimpan di memori per instance, bukan global.
- (Ditunda) "Periksa data" untuk laporan tahunan.
- (Disetujui 7 Des 2026) Pembaca blockchain untuk verifikasi memakai `ChainGateway` dengan akun acak sementara (tanpa saldo, bukan owner, tidak pernah menandatangani); `PLATFORM_PRIVATE_KEY` tidak dimuat. Mode baca-saja di `lib/chain/gateway.ts` bisa menggantikannya nanti.
- (Disetujui 7 Des 2026) Uji manual verifikasi di browser sungguhan (termasuk segel nyata `TERA-4LQTAX4Z`) digeser ke tahap pengujian akhir (Fase 6).
- Nama produk dan identitas visual final.
- Penyedia LLM dan model.
- (Sudah diputuskan) Memakai kontrak `TeraRegistry` (bagian 14), dengan mode `tx-data` sebagai cadangan.
- (Sudah diputuskan, 6 Des 2026) Kolom `reports.submitted_at` ditambahkan sebagai dasar batas waktu kirim ulang segel `pending` (5.2 langkah 5).
- (Disetujui 7 Des 2026) Baris `reports` `pending` dibuat sebelum transaksi dikirim; `data_hash`, `file_hash`, `file_path`, dan `tx_hash` boleh kosong selama `pending` (migrasi `0007`, `0008`). Kunci advisory tingkat transaksi menjadi bagian MVP (3.5, 5 langkah 2, 4.1). `pg` dipakai saat runtime lewat `DATABASE_URL`. Aksi kirim ulang lewat `{ "resend": true }` (7). Variabel `SEAL_RECEIPT_TIMEOUT_SECONDS` (5 langkah 10).
- (Sudah diputuskan, 6 Des 2026) Kolom `reports.status` (`pending`/`sealed`, default `pending`) ditambahkan, dan `reports.sealed_at` boleh kosong sampai status `sealed` (5 langkah 9 dan 5.2).
- Apakah `trx_date` boleh mundur dalam periode `open` (BR-05, default: boleh).
- (Disetujui 7 Des 2026) Perluasan data kanonis 3.0: `channel`, `created_at`, `note`, dan `source` ikut di-hash, dan transaksi kanonis berubah dari array (versi sebelumnya di 3.1) menjadi objek berkunci terurut. Belum ada laporan nyata yang disegel, sehingga perubahan ini tidak merusak verifikasi apa pun.
- (Disetujui 7 Des 2026) Kolom baru `businesses.opening_cash`, `transactions.channel`, dan `reports.kind`; nilai baru `type = 'prive'` dan `source = 'sample'`; `created_at` menjadi `timestamptz(3)`; batas atas `amount` 1 triliun.
- (Disetujui 7 Des 2026) Data contoh 12 bulan = Januari sampai Desember 2026 (Desember hanya sampai hari seed dijalankan), dan laporan tahunan 2026 untuk demo disegel dengan `ALLOW_SEAL_CURRENT_PERIOD=true`.
- (Disetujui 7 Des 2026) Kolom `reports.covered_until` untuk segel periode atau tahun yang belum berakhir (`ALLOW_SEAL_CURRENT_PERIOD`); tanggalnya ikut di-hash (3.3, 3.8) dan ditampilkan sebagai "Periode sampai tanggal ..." di PDF dan halaman verifikasi.
- (Disetujui 7 Des 2026) Modul rumus turunan (bagian 16) di folder baru `lib/metrics/`.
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

## 16. Rumus tampilan turunan (tidak di-hash)
Semua nilai di bagian ini dihitung ulang dari transaksi `confirmed` setiap kali dibutuhkan. Nilai ini tidak di-hash dan tidak disimpan sebagai sumber kebenaran. Perhitungan memakai bilangan bulat rupiah; persen hanya untuk tampilan. Tanggal memakai zona Asia/Jakarta. Rumus ditulis di satu modul server (`lib/metrics/`) dan dipakai bersama oleh dashboard, PDF, dan halaman verifikasi.

### 16.1 Per periode (bulan atau tahun)
- `pemasukan` = jumlah `amount` dengan `type = 'in'`.
- `pengeluaran` = jumlah `amount` dengan `type = 'out'`.
- `prive` = jumlah `amount` dengan `type = 'prive'`.
- `labaBersih` = `pemasukan - pengeluaran`. Prive tidak mengurangi laba (BR-10).

### 16.2 Saldo kas
- `arusKas(rentang)` = `pemasukan - pengeluaran - prive` dalam rentang itu.
- `saldoKas(t)` = `businesses.opening_cash + arusKas(semua transaksi confirmed dengan trx_date <= t)`.
- Saldo awal periode = `saldoKas` pada hari sebelum tanggal pertama periode. Saldo akhir = `saldoKas` pada tanggal terakhir periode, atau pada hari ini untuk periode berjalan.
- Saldo boleh negatif. Tampilkan dengan tanda minus dan catatan "Periksa saldo awal atau transaksi yang belum dicatat."
- Saldo bergantung pada `opening_cash` dan data di luar periode, sehingga hanya ditampilkan di dashboard dan PDF (dibekukan oleh `fileHash` saat segel), tidak di halaman verifikasi publik.

### 16.3 Ringkasan per saluran
Untuk setiap `channel` (`cash`, `qris`, `transfer`): pemasukan, pengeluaran, prive, dan arus bersih (`pemasukan - pengeluaran - prive`). Invarian yang dites: jumlah semua saluran sama dengan total periode untuk setiap kolom. Saluran tanpa transaksi tetap tampil dengan nilai 0.

### 16.4 Pertumbuhan bulan ke bulan
Definisi:
- Metrik `m` adalah salah satu dari `pemasukan`, `pengeluaran`, atau `labaBersih` (16.1).
- `nilai(B)` = nilai `m` untuk bulan kalender `B`, dihitung dengan rumus 16.1 dari transaksi `confirmed` yang `trx_date`-nya jatuh di bulan `B`. Untuk bulan berjalan, ini berarti transaksi sampai hari ini.
- `prev` = `nilai(B - 1)`, yaitu nilai `m` untuk bulan kalender tepat sebelum `B` (Januari dibandingkan dengan Desember tahun sebelumnya), dengan rumus yang sama.

Aturan:
- Jika usaha tidak punya transaksi `confirmed` pada bulan sebelumnya (termasuk bulan pertama pencatatan), atau `prev = 0`: tampilkan "belum ada pembanding". Selisih dan persen tidak ditampilkan.
- Selain itu: `selisih = nilai(B) - prev` (rupiah, boleh negatif), dan `persen = selisih x 100 / |prev|`, ditampilkan dengan 1 desimal. Hitung dengan bilangan bulat (tanpa float), pembulatan setengah menjauhi nol: `a = |selisih| x 1000`, `b = |prev|`, `persenX10 = tanda(selisih) x floor((2a + b) / (2b))`, lalu tampilkan `persenX10 / 10` dengan koma desimal Indonesia dan tanda `+` atau `-` (misalnya `+16,7%`). Penyebut memakai nilai mutlak agar arah tanda tetap benar ketika laba bulan sebelumnya negatif. Contoh: `prev = 300000`, `nilai(B) = 350000`, maka `selisih = 50000`, `persenX10 = floor((100000000 + 300000) / 600000) = 167`, tampil `+16,7%`. Contoh laba: `prev = -200000`, `nilai(B) = 100000`, maka `selisih = 300000`, tampil `+150,0%`.
- Bulan berjalan diberi label "sampai hari ini", karena dibandingkan dengan bulan sebelumnya yang penuh.
- Grafik: 12 bulan terakhir, batang pemasukan dan pengeluaran, garis laba bersih. Angka selisih dan persen tampil di kartu ringkasan.

### 16.5 Peringatan (aturan sederhana, tanpa AI)
Dievaluasi untuk hari ini (Asia/Jakarta) dan hanya ditampilkan di dashboard pemilik, tidak di PDF atau halaman publik. Nilai env yang kosong atau tidak valid diganti nilai bawaan.
- **Kas menipis.** `rataKeluarHarian` = (pengeluaran + prive dalam 30 hari terakhir, termasuk hari ini) / 30, dibulatkan ke bawah. Peringatan muncul jika `saldoKas(hari ini) <= 0`, atau jika `rataKeluarHarian > 0` dan `saldoKas(hari ini) < rataKeluarHarian x ALERT_CASH_LOW_DAYS` (bawaan `7`). Teks: "Kas tinggal cukup untuk sekitar N hari pengeluaran", dengan `N = floor(saldo / rataKeluarHarian)`; jika saldo <= 0: "Saldo kas habis atau minus".
- **Pengeluaran melonjak.** `mingguIni` = pengeluaran (`out`) 7 hari terakhir, termasuk hari ini. `dasar` = pengeluaran pada 28 hari sebelum 7 hari itu, dibagi 4 dan dibulatkan ke bawah. Syarat data: transaksi `confirmed` pertama usaha harus bertanggal paling lambat 35 hari sebelum hari ini (`hari ini - trx_date pertama >= 35 hari`), agar 7 hari terakhir dan 28 hari pembanding terisi penuh. Jika syarat ini tidak terpenuhi, kartu peringatan menampilkan "Data belum cukup untuk memantau lonjakan pengeluaran", bukan peringatan. Jika terpenuhi, peringatan muncul jika `dasar > 0`, `mingguIni x 100 >= dasar x ALERT_SPEND_SPIKE_PERCENT` (bawaan `150`), dan `mingguIni - dasar >= ALERT_SPEND_SPIKE_MIN_RUPIAH` (bawaan `100000`). Teks: "Pengeluaran 7 hari terakhir Rp X, naik Y% dari rata-rata mingguan Rp Z."
- Peringatan bersifat informasi, bukan nasihat keuangan, dan tidak memblokir aksi apa pun.

## 17. Data contoh untuk demo
- Skrip seed (server, service role) membuat satu akun demo dan satu usaha fiktif dari sektor UMKM atau kreatif dengan nama yang jelas fiktif, beserta 12 bulan transaksi: Januari sampai Desember 2026. Desember hanya sampai hari seed dijalankan, karena BR-05 melarang tanggal di masa depan.
- Semua transaksi seed memakai `source = 'sample'` (BR-12). `created_at` diisi oleh skrip seed di server dan boleh mengikuti `trx_date`, agar data contoh tampak realistis. Aturan CLAUDE.md nomor 5 tetap terpenuhi: nilai ini tidak pernah datang dari klien.
- Isi wajib: ketiga jenis (`in`, `out`, `prive`) dan ketiga saluran; hari tanpa transaksi di setiap bulan; minimal satu koreksi (`corrects_id`); satu bulan dengan lonjakan pengeluaran yang memicu 16.5; satu masa kas menipis; pertumbuhan naik dan turun antarbulan; nominal rupiah bulat yang realistis.
- Label wajib: banner "Data contoh" di dashboard, buku kas, halaman laporan, dan halaman verifikasi setiap kali data yang ditampilkan memuat transaksi `sample`. Di PDF, tulisan "DATA CONTOH" ada di header setiap halaman (5.1, 5.4). Karena `source` ikut di-hash (3.0), label tidak bisa dihapus diam-diam: mengubah `source` membuat verifikasi "tidak cocok".
- Penyegelan data contoh memakai jalur segel normal (bagian 5 dan 5.3), bukan jalan pintas. Setiap segel adalah satu transaksi Sepolia, sehingga saldo wallet testnet perlu cukup untuk sekitar 13 segel (12 bulan dan 1 tahunan; data ukur gas di 3.5).
