# DESIGN.md — Tera (tema terang "Hijau Segel")

Panduan tampilan untuk frontend Tera. **Acuan utama adalah file mockup di `docs/mockup/`** (salinan artboard "Tera — Mockup Website"; cara membacanya di `docs/mockup/README.md`). Untuk ukuran, warna, padding, radius, bobot huruf, dan susunan tiap halaman, **samakan persis dengan file mockup halaman itu**. Dokumen ini berisi token bersama, aturan gerak, dan aturan yang tidak terlihat di mockup (responsif, aksesibilitas). Kalau ada beda, mockup yang menang, kecuali soal gerak (bagian 8) dan aksesibilitas.

Aturan teknis (file mana yang boleh disentuh, `data-testid`, props) ada di `docs/SERAH-TERIMA-FE.md`
dan `CLAUDE.md`. Dokumen ini hanya mengatur tampilan.

---

## 1. Karakter

- **Terang, bersih, tenang.** Latar abu kehijauan sangat muda, kartu putih, hijau sebagai warna kepercayaan.
- **Satu momen gelap yang hidup:** hero landing (dan panel kiri halaman masuk/daftar/onboarding) memakai
  latar hijau sangat gelap dengan kolom kaca bercahaya yang **terus beranimasi**. Di luar itu, tampilan tenang.
- **Angka adalah isi utama.** Nominal rupiah besar, tebal, `tabular-nums`. Label kecil dan abu.
- **Jujur.** Status selalu warna + ikon + teks. Data contoh selalu diberi label "data contoh".

## 2. Token warna

Taruh sebagai variabel CSS di `:root` pada `app/globals.css`. **Proyek ini tidak memakai Tailwind** (walau
`CLAUDE.md` menyebutnya); jangan memasang Tailwind atau library UI.

```css
:root {
  /* Dasar */
  --bg: #F3F5F1;            /* latar halaman */
  --surface: #FFFFFF;       /* kartu, input */
  --surface-muted: #F5F8F5; /* baris info, kotak catatan */
  --border: #E2E8E3;
  --border-strong: #D5DDD7; /* garis input */

  /* Teks */
  --text: #0B1F14;          /* judul, angka */
  --text-label: #2B3A31;    /* label form */
  --text-muted: #55635B;    /* teks kedua, keterangan */

  /* Hijau */
  --primary: #15803D;       /* tombol utama (teks putih), tautan, angka positif */
  --primary-hover: #116A33;
  --accent: #22C55E;        /* isi grafik, garis atas tombol, progress */
  --accent-bright: #3DDC84; /* hanya di atas latar gelap */
  --accent-soft: #EAF5EE;   /* latar ikon, badge hijau */
  --accent-band: #E6F0E9;   /* pita section "Cara kerja" */

  /* Status */
  --danger: #C2412D;  --danger-bg: #FDF1EE;  --danger-border: #F5C9BE;
  --warn:   #A15C07;  --warn-bg:   #FEF5E4;  --warn-border:   #F6DDB0;
  --success-bg: rgba(34,197,94,0.08); --success-border: rgba(34,197,94,0.25);

  /* Sidebar aplikasi */
  --side-bg: #0A2A1A;
  --side-text: #B9CCC0;
  --side-active-bg: rgba(34,197,94,0.08);
  --side-active-text: #3DDC84;

  /* Latar gelap hero */
  --hero-1: #020C07; --hero-2: #04160D; --hero-3: #062A17;

  /* Bentuk */
  --radius-sm: 10px;   /* input, tombol kecil, item nav */
  --radius-md: 12px;   /* tombol utama */
  --radius-lg: 18px;   /* kartu */
  --radius-pill: 9999px;
  --shadow-card: 0 1px 2px rgba(16,40,28,0.04), 0 10px 30px rgba(16,40,28,0.06);
  --shadow-primary: 0 8px 24px rgba(22,163,74,0.28);

  /* Gerak */
  --ease-out: cubic-bezier(0.2, 0.8, 0.2, 1);
}
```

Kontras: teks putih di atas `--primary` lolos AA. **Jangan** menaruh teks putih di atas `--accent` /
`--accent-bright`, dan jangan memakai `--accent-bright` untuk teks di latar terang.

## 3. Tipografi

- **Montserrat** (lisensi OFL, aman untuk aturan lomba) lewat `next/font/google` di `app/layout.tsx`,
  bobot 400/500/600/700, sebagai `--font-sans`. Fallback `system-ui, sans-serif`.
- `font-variant-numeric: tabular-nums` di `body` supaya angka rupiah rata.

| Peran | Ukuran | Bobot | Catatan |
|---|---|---|---|
| Judul hero landing | 56px (ponsel 36px) | 700 | line-height 1.1, letter-spacing -0.02em |
| Judul section landing | 36px (ponsel 28px) | 700 | |
| Judul halaman aplikasi | 30px (ponsel 24px) | 700 | |
| Judul kartu | 16–18px | 600 | |
| Angka di kotak metrik | 20px | **500** | letter-spacing -0.02em; warna `--text`, negatif `--danger`, saldo akhir `--primary`. Kotak: padding 14px, radius 12px, latar `--surface-muted`, garis `--border` |
| Isi | 15px | 400 | line-height 1.6 |
| Label form | 13px | 500 | `--text-label` |
| Keterangan / bantuan | 12–13px | 400 | `--text-muted` |

Teks pakai huruf kalimat (sentence case). Tidak ada label HURUF BESAR.

## 4. Latar

**Halaman aplikasi** (dasbor, transaksi, laporan, profil, verifikasi): pola terang `.pat` — beberapa cahaya
hijau lembut di pojok + titik-titik halus. Dipasang di pembungkus konten, bukan di kartu.

```css
.pat {
  background-color: var(--bg);
  background-image:
    radial-gradient(38% 28% at 92% 4%, rgba(34,197,94,0.22), transparent 70%),
    radial-gradient(30% 22% at 4% 38%, rgba(34,197,94,0.18), transparent 70%),
    radial-gradient(34% 24% at 96% 72%, rgba(61,220,132,0.18), transparent 70%),
    radial-gradient(28% 20% at 18% 96%, rgba(34,197,94,0.16), transparent 70%),
    linear-gradient(115deg, transparent 30%, rgba(255,255,255,0.65) 42%, transparent 54%),
    radial-gradient(rgba(21,128,61,0.14) 1px, transparent 1.3px);
  background-size: 100% 100%, 100% 100%, 100% 100%, 100% 100%, 100% 100%, 22px 22px;
  background-attachment: fixed;
}
```

**Hero gelap** (landing, CTA bawah, panel kiri masuk/daftar/onboarding): lihat bagian 8.1.

## 5. Komponen dasar (kelas CSS di `globals.css`)

| Kelas | Tampilan |
|---|---|
| `.btn` | tinggi min 44px, padding 12px 18px, radius `--radius-sm`, font 600 15px, transisi 150ms |
| `.btn-primary` | latar `--primary`, teks putih, `border-top: 1px solid var(--accent)`, `--shadow-primary`; hover `--primary-hover` |
| `.btn-secondary` | latar `#F1F4F1`, garis `--border-strong`, teks `--text` |
| `.btn-danger` | latar `--danger-bg`, garis `--danger-border`, teks `--danger` |
| `.btn-ghost-dark` | untuk latar gelap: kaca `rgba(255,255,255,0.08)`, garis `rgba(255,255,255,0.18)`, teks putih |
| `.card` | latar `--surface`, garis `--border`, radius `--radius-lg`, `--shadow-card`, padding 22–24px |
| `.field` | kolom label + input + bantuan/galat, gap 6px |
| input/select/textarea | padding 12px 14px, radius `--radius-sm`, garis `--border-strong`, fokus: garis `--primary` + ring `0 0 0 3px rgba(21,128,61,0.18)` |
| `.field-error` | 12px `--danger`, input-nya diberi garis `--danger` |
| `.badge` | pill 12px/600, padding 4px 10px; varian `-green`, `-warn`, `-danger`, `-muted` |
| `.notice-*` | kotak radius 12px dengan ikon; info hijau muda, error `--danger-bg`, sukses `--success-bg` |
| segmented (jenis transaksi) | wadah `#EEF2EE` + garis `--border`, padding 4px, radius 12px; tombol radius 9px, 14px, tinggi min 44px; **aktif: latar penuh** (Pemasukan `--primary`, Pengeluaran `--danger`, Prive `--warn`) dengan teks putih 600; tidak aktif: transparan, teks `--text-muted` |
| tabel | label jenis berupa pil: Pemasukan hijau (`--success-bg`/`--primary`), Pengeluaran (`--danger-bg`/`--danger`), Prive (`--warn-bg`/`--warn`); kepala 12px/600 `--text-muted`, baris 14px, garis `--border`, nominal rata kanan |

Fokus keyboard: `outline: 2px solid var(--primary); outline-offset: 3px` di latar terang,
`var(--accent-bright)` di latar gelap. Jangan pernah `outline: none` tanpa pengganti.

Ikon: SVG garis buatan sendiri (stroke 1.7–2, ujung bulat), ukuran 16–20px, dalam kotak 38px radius 11px
berlatar `--accent-soft`. Jangan pakai pustaka ikon.

## 6. Tata letak aplikasi

- **Desktop (≥ 900px):** sidebar kiri 220px, padding 24px 16px, logo tinggi 30px, menu 15px **tanpa ikon** (ikon hanya di tab bar ponsel), kotak usaha di bawah: padding 14px, radius 12px, latar rgba(255,255,255,0.03), nama 13px/600 putih, email 12px, "Keluar" berupa tautan teks 13px `--side-text` (bukan tombol besar). Latar `--side-bg`. Item nav: padding 11px 12px, radius 10px, teks
  `--side-text`; aktif: latar `--side-active-bg`, teks `--side-active-text`, 600. Konten kanan berlatar `.pat`,
  padding 28px 32px, lebar isi maksimum 1120px.
- **Ponsel (< 900px):** sidebar hilang. Di atas: bar tipis (logo + nama usaha + tombol Keluar). Di bawah:
  **tab bar tetap** berisi 4 menu (ikon + label 11px), tinggi 64px + `env(safe-area-inset-bottom)`;
  konten diberi `padding-bottom` agar tidak tertutup. Pemilik warung memakai HP, jadi ini prioritas.
- Halaman per rute mengikuti artboard mockup: Dasbor, Transaksi (form kiri + tabel kanan di desktop, bertumpuk
  di ponsel), Laporan, Profil usaha (form kiri + kartu kelengkapan/simpan kanan, sticky di desktop),
  Verifikasi publik (header gelap tipis + status besar di atas).
- **Masuk / Daftar / Onboarding:** dua kolom. Kiri panel gelap hero (bagian 8.1) dengan judul
  "Catat hari ini, segel di akhir bulan." dan kartu pratinjau; kanan form di kartu putih. Di ponsel panel kiri
  disembunyikan, form penuh.

## 7. Status (selalu warna + ikon + teks)

| Status | Warna | Ikon |
|---|---|---|
| Cocok / Tersegel / Asli | `--primary` di atas `--success-bg` | centang dalam lingkaran |
| Tidak cocok / Berbeda | `--danger` di atas `--danger-bg` | silang |
| Menunggu / Sedang disegel | `--warn` di atas `--warn-bg` | jam / spinner |
| Tidak ditemukan / Belum bisa diperiksa | `--text-muted` di atas `--surface-muted` | tanda tanya |

Halaman verifikasi: status besar di paling atas, satu kalimat penjelasan di bawahnya, baru detail.

## 8. Gerak (animasi)

Prinsip: **satu momen hidup (hero), sisanya lembut.** Hanya animasikan `transform` dan `opacity`
(dan `filter` hanya di hero). Tanpa library animasi: cukup CSS + `IntersectionObserver`.
Semua animasi mati di `@media (prefers-reduced-motion: reduce)` — konten langsung tampil, latar hero diam
(tetap terlihat gradasinya). Ini wajib untuk aksesibilitas, bukan pilihan.

### 8.1 Latar hero beranimasi terus (`components/motion/HeroBackground.tsx`)

Komponen server (tanpa state), dipakai di hero landing, CTA bawah, dan panel kiri halaman masuk/daftar/onboarding.
Lapisan dari bawah ke atas, semua `position: absolute; inset: 0; pointer-events: none; aria-hidden="true"`:

1. **Dasar:** `linear-gradient(180deg, var(--hero-1) 0%, var(--hero-2) 45%, var(--hero-3) 100%)`.
2. **Kolom kaca (`.cols` > 28 × `.col`):** flex, tiap kolom `flex: 1`, garis kanan `rgba(255,255,255,0.05)`,
   `box-shadow: inset 1px 0 0 rgba(255,255,255,0.06)`. Latar tiap kolom gradasi vertikal hijau yang paling
   terang di tengah dan meredup ke tepi. Hitung **deterministik** (tanpa `Math.random`, supaya tidak ada
   hydration mismatch):
   ```ts
   const n = 28, mid = (n - 1) / 2;
   const jit = [0.9,1.15,0.8,1.05,1.25,0.85,1.1,0.95,1.2,0.8,1.0,1.3,0.9,1.15,1.1,0.85,1.25,0.95,1.05,0.8,1.2,0.9,1.0,1.15,0.85,1.1,0.95,1.2];
   // kolom i:
   const t = 1 - Math.abs(i - mid) / mid;
   const a = (0.05 + 0.32 * Math.pow(t, 1.4)) * jit[i];
   const b = Math.min(0.75, a * 1.9);
   // background: linear-gradient(180deg, rgba(34,197,94,0) 0%, rgba(34,197,94,a) 55%, rgba(61,220,132,b) 100%)
   // animation-delay: -((i * 0.73) % 7)s
   ```
   Kilau bawah tiap kolom lewat `::after` (46% tinggi, `linear-gradient(180deg, transparent, rgba(255,255,255,0.08))`).
3. **Animasi kolom "berkilau" (samakan persis dengan mockup):** gradasi dipasang langsung sebagai `background` tiap `.col` (lewat `--col-bg`), lalu `.col` dianimasikan `@keyframes shimmer { 0% { filter: brightness(.75) } 100% { filter: brightness(1.35) } }`, `7s ease-in-out infinite alternate`, dengan `animation-delay` per kolom. Jangan diganti `opacity` pada `::before`: hasilnya lebih redup dan kurang kontras dari mockup. Delay berbeda per kolom → gelombang acak.
   Di panel kiri halaman masuk/daftar/onboarding tambahkan lapisan gelap di atas latar (di bawah konten): `linear-gradient(180deg, #020C07 0%, rgba(2,12,7,.8) 22%, rgba(2,12,7,.2) 60%, transparent 80%), linear-gradient(90deg, rgba(2,12,7,.85) 0%, transparent 30%, transparent 75%, rgba(2,12,7,.7) 100%)`.
4. **Sapuan cahaya (`.sweep`):** pita 35% lebar, `linear-gradient(90deg, transparent, rgba(180,255,210,0.10), transparent)`,
   mulai `left: -35%`, `@keyframes sweep { to { transform: translateX(400%) } }`, `11s linear infinite`.
5. **Cahaya bawah bernapas (`.glow`):** `left: 15%; right: 15%; bottom: -25%; height: 75%`,
   `radial-gradient(50% 50% at 50% 100%, rgba(61,220,132,0.55), transparent 70%)`, `filter: blur(30px)`,
   `@keyframes napas { from { opacity: .65; transform: scale(1) } to { opacity: 1; transform: scale(1.08) } }`,
   `6s ease-in-out infinite alternate`.
6. **Potongan setengah heksagon** (hanya hero landing, prop `notch`): `.notch-edge` (garis cahaya hijau,
   `linear-gradient(180deg, rgba(120,255,180,0.55), rgba(61,220,132,0.15))`, blur 1px, 6px lebih lebar)
   lalu `.notch` berwarna `--bg`, `clip-path: polygon(17% 0, 83% 0, 100% 100%, 0 100%)`, lebar 560px
   (maks 70%), tinggi 90px, menempel di bawah tengah. Hero diberi `padding-bottom: 136px` supaya potongan
   **tidak menyentuh 3 kartu hero**.

Hemat baterai: atribut `data-paused` dipasang oleh skrip klien kecil saat hero tidak terlihat di layar atau tab
tidak aktif (`document.visibilityState`) → `animation-play-state: paused` pada semua lapisan.

### 8.2 Tiga kartu hero: animasi hover

Kartu: kaca gelap `rgba(255,255,255,0.06)`, garis `rgba(255,255,255,0.14)`, `backdrop-filter: blur(14px)`,
radius 18px. Kartu tengah (laporan tersegel) melayang pelan: `@keyframes floaty { 50% { transform: translateY(-6px) } }`
`6s ease-in-out infinite`.

Saat **hover atau `:focus-within`** (efek angkat hanya di `@media (hover: hover)`; fokus keyboard selalu dapat efek garis):
- Angkat: `transform: translateY(-8px) scale(1.02)`, transisi `280ms var(--ease-out)`.
- Garis menyala: `border-color: rgba(61,220,132,0.55)` +
  `box-shadow: 0 24px 60px rgba(34,197,94,0.28), 0 0 0 1px rgba(61,220,132,0.25)`.
- **Kilau lewat sekali:** `::after` pita diagonal `linear-gradient(115deg, transparent 35%, rgba(255,255,255,0.18) 50%, transparent 65%)`
  bergerak `translateX(-120%) → translateX(120%)` dalam 700ms saat hover dimulai (bukan berulang).
- Isi kecil ikut hidup (satu per kartu, halus):
  - Kartu laba: badge "+2,3%" naik 2px.
  - Kartu tersegel: ikon segel berputar 12° lalu kembali (400ms).
  - Kartu verifikasi: dua tanda "Cocok ✓" berdenyut sekali berurutan (scale 1 → 1.12 → 1, delay 0 dan 120ms).
- Kartu tengah: animasi `floaty` dijeda (`animation-play-state: paused`) saat hover supaya tidak bertabrakan.
- Kartu lain tetap seperti biasa (jangan diredupkan).
- Di ponsel kartu samping disembunyikan; kartu tengah tetap ada dan tetap melayang.

### 8.3 Animasi saat scroll (`components/motion/Reveal.tsx`)

Teks dan kartu di bawah hero muncul saat masuk layar.

- Tandai elemen dengan `data-reveal` (nilai: `up` bawaan, `fade`, `scale`, `left`, `right`).
- Satu komponen klien `<RevealRoot>` membungkus isi landing: saat mount menambah kelas `reveal-ready` ke
  dirinya, lalu satu `IntersectionObserver` memberi kelas `is-visible` saat 15% elemen masuk layar dan menghapusnya
  hanya saat elemen **keluar penuh**, jadi animasi berulang dari atas maupun bawah. Elemen yang keluar lewat atas
  diberi `from-above` (posisi sembunyi `translateY` negatif) supaya tidak berkedip di tepi layar.
- **Konten tetap terlihat tanpa JS:** elemen hanya disembunyikan jika pembungkusnya punya `reveal-ready`.
  ```css
  .reveal-ready [data-reveal]:not(.is-visible) { opacity: 0; transform: translateY(24px); }
  .reveal-ready [data-reveal="fade"]:not(.is-visible) { transform: none; }
  .reveal-ready [data-reveal="scale"]:not(.is-visible) { transform: translateY(16px) scale(0.96); }
  .reveal-ready [data-reveal="left"]:not(.is-visible) { transform: translateX(-24px); }
  .reveal-ready [data-reveal="right"]:not(.is-visible) { transform: translateX(24px); }
  [data-reveal] { transition: opacity 600ms var(--ease-out), transform 600ms var(--ease-out);
                  transition-delay: calc(var(--i, 0) * 80ms); }
  @media (prefers-reduced-motion: reduce) {
    .reveal-ready [data-reveal] { opacity: 1 !important; transform: none !important; transition: none; }
  }
  ```
- Urutan dalam satu section: judul (`--i: 0`) → paragraf (`--i: 1`) → kartu-kartu (`--i: 2, 3, 4…`, maks 6 supaya
  tidak terlalu lama).

Pemetaan di landing:

| Section | Gerak |
|---|---|
| Fitur | judul + paragraf `up`; 6 kartu fitur `scale` berurutan. Hover kartu: angkat 4px + garis hijau tipis |
| Cara kerja (Catat → Segel → Verifikasi) | 3 langkah `up` berurutan. **Tanpa garis penghubung** antar-kartu (dicoba dan mengganggu); urutan cukup dari nomor 1/2/3 |
| Contoh hasil verifikasi | kartu "Cocok" `left`, kartu "Tidak cocok" `right` |
| Cek keaslian laporan | kartu `fade` |
| CTA bawah | judul `up`; latar memakai `HeroBackground` (tanpa notch) yang juga terus beranimasi |

### 8.4 Parallax ringan (`components/motion/Parallax.tsx`)

Elemen dengan `data-parallax="<kecepatan>"` digeser `translate3d` relatif terhadap section-nya (`data-parallax-scope`),
maksimum ±80px. Satu listener scroll pasif + `requestAnimationFrame`, hanya menghitung section yang terlihat. Mati (transform
`none`) di lebar layar < 900px dan saat `prefers-reduced-motion: reduce`. Teks section di bawah hero tidak diberi parallax.

| Elemen | Kecepatan |
|---|---|
| Hero: kolom latar / isi teks | 0.25 / -0.08 |
| Hero: kartu kiri / tengah / kanan (di `.hero-slot`, bukan `.hero-card`) | 0.06 / -0.04 / 0.1 |
| Cahaya dekoratif Fitur dan Cara kerja | 0.12 |
| Kolom latar CTA bawah | 0.2 |

**Halaman aplikasi** (dasbor, transaksi, dll.): tanpa animasi scroll — alat kerja harus terasa cepat. Cukup:
fade-in 200ms isi halaman, kartu metrik dasbor `fade` sekali saat data pertama tampil,
dan transisi 150ms untuk hover tombol/baris. Spinner saat menyegel tetap ada.

## 9. Landing page (`/`)

Urutan isi (wajib sesuai `docs/SPEC.md` bagian 15.3):

1. **Header kaca mengambang** (margin atas 28px): logo, tautan Fitur / Cara kerja / Cek laporan (anchor), Masuk,
   tombol "Daftar gratis".
2. **Hero** (latar 8.1 + notch): pill kecil "Pembukuan UMKM yang bisa dibuktikan", judul
   **"Catat mudah, segel laporan, buktikan ke bank"** (kalimat dari SPEC; jangan klaim "dipercaya bank"),
   paragraf, tombol "Mulai mencatat gratis" dan "Cek laporan yang saya terima", lalu 3 kartu (8.2) berisi
   **data contoh** dan diberi label "data contoh".
3. **Fitur** (6 kartu): segel di blockchain, catat dalam hitungan detik, prive dipisah, analisis biaya dan BEP,
   ringkasan per saluran, peringatan kas.
4. **Cara kerja** di pita `--accent-band` bergaris kisi: Catat, Segel, Verifikasi.
5. **Contoh hasil verifikasi:** satu kartu "Cocok" dan satu "Tidak cocok" (ilustrasi).
6. **Cek keaslian laporan:** input ID dokumen (mis. `TERA-QMZ6W6B6`) + tombol "Periksa" → `/v/<docId>`.
   Kosong → pesan galat di bawah input.
7. **Catatan jujur:** "Tera membuktikan laporan tidak berubah sejak disegel, bukan kebenaran data awal."
8. **CTA** gelap beranimasi + tombol Daftar.
9. **Footer** sederhana.

Teks landing ditambahkan ke `lib/text.ts` sebagai `T.landing`.

## 10. Larangan

- Tanpa Tailwind, library UI, library animasi, pustaka ikon, atau template (aturan lomba).
- Jangan menulis "mencegah manipulasi" / "anti-korupsi" / "dijamin benar".
- Jangan mengubah nama props dan `data-testid` (daftar di `docs/SERAH-TERIMA-FE.md`).
- Peta Leaflet: `.profile-map` harus tetap punya tinggi tetap; atribusi OpenStreetMap tetap terlihat.
