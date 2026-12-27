# ADR-0001: Backend NestJS dan database PostgreSQL

- **Status:** Diterima
- **Tanggal:** 2026-12-16
- **Menggantikan:** System Blueprint v1.0, bagian 5.1 (Technology Stack) dan
  keputusan "Backend Laravel / Database MySQL / Sanctum" pada Stage 2.4

## Konteks

Blueprint v1.0 menetapkan Laravel (PHP), MySQL, dan Laravel Sanctum. Sebelum
kode backend dibuat, pemilik proyek menimbang biaya hosting untuk demo online
dengan target biaya Rp0.

Temuan yang mendorong perubahan (diperiksa pada 2026-12-16; syarat layanan
gratis sering berubah, jadi harus diperiksa ulang saat Stage 13):

- Hosting PHP gratis yang bisa menjalankan Composer dan Artisan sangat terbatas.
- Opsi MySQL terkelola gratis menyusut: beberapa penyedia menghentikan paket
  gratis MySQL-nya. Alternatif yang kompatibel MySQL (TiDB) bukan MySQL asli,
  sehingga fitur yang kita andalkan (foreign key, row locking) harus diuji
  khusus di sana.
- Sanctum SPA cookie butuh frontend dan backend berada di situs yang sama.
  Masalah ini ada di stack mana pun, tetapi lebih mudah dikelola bila frontend
  dan backend memakai satu bahasa dan satu alur deploy.
- Tidak ada kode backend yang ditulis, sehingga biaya pindah paling kecil
  sekarang.

## Keputusan

| Area | Sebelum | Sesudah |
| --- | --- | --- |
| Backend | Laravel (PHP) | NestJS (Node.js, TypeScript) |
| ORM dan migration | Eloquent, Artisan migration | Drizzle ORM, Drizzle Kit |
| Database | MySQL 8 | PostgreSQL 16 |
| Autentikasi | Laravel Sanctum | Sesi berbasis cookie HttpOnly di sisi server; mekanisme dipilih di Stage 4 |
| Testing backend | PHPUnit | Vitest dan Supertest |

Runtime adalah Node.js (bukan Bun: runtime Bun di Vercel masih beta saat
keputusan ini dibuat).

Tidak berubah: frontend Next.js, arsitektur frontend dan backend terpisah,
REST di bawah `/api/v1`, format respons dan error, RBAC multi-role, aturan
bisnis tiket, aset, dan SLA, penyimpanan waktu dalam UTC, single tenant,
soft delete selektif, target biaya Rp0, dan Docker hanya untuk layanan lokal.

## Alternatif yang dipertimbangkan

- **Tetap Laravel + MySQL.** Desain sudah ada, tetapi hosting dan database
  gratis lebih rapuh (lihat Konteks).
- **NestJS + Prisma.** Lebih ramah pemula. Drizzle dipilih karena aturan bisnis
  kita bergantung pada fitur SQL (row locking, transaksi, constraint, partial
  index) dan Drizzle lebih dekat ke SQL. Dukungan tiap fitur itu di Drizzle
  harus diverifikasi saat implementasi Stage 4.
- **Express atau Hono polos.** Lebih banyak yang harus dirakit sendiri
  (struktur modul, DI, validasi) untuk 30 tabel dan RBAC.
- **Bun sebagai runtime.** Ditunda sampai keluar dari beta untuk produksi.

## Konsekuensi

Positif:
- Satu bahasa (TypeScript) di seluruh stack, tipe API bisa dibagi.
- PostgreSQL menyediakan partial unique index dan CHECK constraint, sehingga
  aturan seperti "satu aset hanya satu assignment aktif" bisa dijamin database.
- Demo online dengan biaya Rp0 memungkinkan (kandidat: Supabase untuk
  PostgreSQL dan storage, Vercel untuk frontend; backend belum diputuskan).

Negatif dan pekerjaan lanjutan:
- Skema Stage 2.2 harus di-port ke PostgreSQL (`BIGINT UNSIGNED`, `JSON`,
  `TIMESTAMP`, `FULLTEXT`, kolom VARCHAR bernilai enum) menjadi skema v1.1.
- Kontrak API Stage 2.3 bagian autentikasi harus ditulis ulang untuk NestJS.
- Pengganti konsep Laravel: Form Request menjadi DTO dengan ValidationPipe,
  Policy menjadi Guard dan service otorisasi, Artisan scheduler menjadi
  penjadwal NestJS. Penjadwal SLA perlu dirancang khusus bila backend demo
  berhenti saat idle.
- Penyimpanan lampiran tiket (disk lokal vs object storage) diputuskan di
  Stage 6.
- Free tier layanan hosting punya batas (misalnya project dijeda setelah
  tidak aktif); batasnya diverifikasi ulang di Stage 13.
- Versi mayor PostgreSQL lokal (16) harus disamakan dengan database demo.
