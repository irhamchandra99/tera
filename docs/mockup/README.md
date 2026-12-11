# Mockup Tera (salinan untuk acuan)

Salinan file artboard dari mockup "Tera — Mockup Website"
(https://claude.ai/artifact/BXrmBjxNPz4wYwrtkxiRNj), diambil 12 Des 2026.

**Ini acuan tampilan, bukan kode yang dipakai aplikasi.** Jangan diimpor, jangan disalin mentah ke komponen.

Cara membacanya:
- Setiap file adalah satu halaman. Gaya ditulis inline (`style="..."`) dan di blok `<style>` di atas.
  Ambil nilai persisnya dari sini: ukuran huruf, bobot, warna, padding, radius, bayangan, lebar kolom.
- Sintaks khusus mockup, abaikan: `<x-dc>`, `<helmet>`, `{{ ... }}`, `<sc-for>`, `<sc-if>`, `hint-*`,
  `class Component extends DCLogic`, `data-props`. Isi daftar/angka di dalam `renderVals()` hanya data contoh.
- `/_blob/...` adalah logo; di aplikasi pakai `/tera-logo.png`.
- Teks aplikasi tetap dari `lib/text.ts`; data tetap dari props. Jangan memindahkan data contoh ke aplikasi.

| File | Rute |
|---|---|
| `Main.dc.html` | `/` (landing) |
| `Masuk.dc.html`, `Daftar.dc.html` | `/login`, `/signup` |
| `Onboarding.dc.html` | `/onboarding` |
| `Dashboard.dc.html`, `AnalisisBEP.dc.html` | `/dashboard` (AnalisisBEP = keadaan saat BEP terhitung) |
| `Catat.dc.html` | `/transactions` |
| `Laporan.dc.html` | `/reports` |
| `Profil.dc.html` | `/profile` |
| `Verifikasi.dc.html` | `/v/[docId]` |
