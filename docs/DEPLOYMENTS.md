# Deployments TeraRegistry

Catatan resmi alamat kontrak `TeraRegistry`. Aplikasi membaca alamat hanya dari `TERA_CONTRACT_ADDRESS` (CLAUDE.md aturan 13), dan nilainya harus sama dengan alamat aktif di bawah.

## Aktif

| Kolom | Nilai |
| --- | --- |
| Jaringan | Sepolia (chain id `11155111`) |
| Alamat | `0xc29B65A9d5a1a75b5Fe8bB01e23Eb85242b2B92C` |
| Tx deploy | `0x7b44580250fd66b6b90b76f8f91978ad328a8c7877906d45c05a077ca22c5770` |
| Blok | `12284477` |
| Owner | `0xC598F7050c94DeE1dD70A7b2D32C98B759065b91` (`PLATFORM_ADDRESS`) |
| Verifikasi Etherscan | Terverifikasi |
| Tautan | https://sepolia.etherscan.io/address/0xc29B65A9d5a1a75b5Fe8bB01e23Eb85242b2B92C |
| Tanggal | 7 Des 2026 |
| Compiler | solc `0.8.24`, optimizer aktif `200` runs, EVM `cancun` |
| Gas deploy | `2.548.497` |
| Skrip | `contracts/script/Deploy.s.sol` (keystore Foundry, tanpa private key di repo) |

## docId yang terpakai permanen

Seal tidak bisa dihapus atau ditimpa. docId di bawah sudah tercatat di kontrak aktif dan **tidak boleh dipakai dokumen nyata**.

| docId | Tujuan | Tx | Blok | Gas |
| --- | --- | --- | --- | --- |
| `TERA-SMOKE001` | Smoke test (`contracts/script/Smoke.s.sol`), hash contoh `sha256("tera smoke test data")` dan `sha256("tera smoke test file")` | `0x042f56b18315644fef01007c370d236ff995061704f0410851f9d97425366adc` | `12284501` | `352.915` |

`TERA-SMOKE001` tidak punya baris `reports`, jadi halaman `/v/TERA-SMOKE001` menampilkan "Dokumen tidak ditemukan". Jika generator docId kebetulan menghasilkan `TERA-SMOKE001`, `seal` akan revert `AlreadySealed` dengan hash berbeda dan ditangani sebagai `SEAL_CONFLICT` (SPEC bagian 5 langkah 8).

## Catatan gas

Gas di Sepolia jauh lebih tinggi daripada tes lokal (`seal`: 352.915 di Sepolia, sekitar 90 ribu di lokal). Sepolia memakai repricing Glamsterdam (EIP-8037), sedangkan estimasi Foundry 1.5.1 belum. Aplikasi wajib memakai estimasi gas dari node ditambah margin (SPEC bagian 3.5). File `contracts/.gas-snapshot` adalah baseline gas lokal Foundry, bukan gas di Sepolia.

## Riwayat percobaan gagal

Dua percobaan deploy sebelumnya tidak menghasilkan kontrak. Alamat di bawah **tidak berisi kode dan tidak boleh dipakai**.

| Alamat | Tx | Hasil |
| --- | --- | --- |
| `0x510e4d4be782f3e123e2f59a94cf8999a288ebfc` | `0x56f3f74b1bb4d285a77dcf9927a0c0c61d8dde39d197dea2d32cbc1a83b8bce1` | Gagal, tidak ada kode di alamat |
| `0x7d2a0740fa1843364e911349ea6575a6e15165a5` | `0xd10fb272bbfa4013aeb3ee9b11c336f34e8bd641f47f55ab01fb89fbb9980c4e` | Gagal, tidak ada kode di alamat |
