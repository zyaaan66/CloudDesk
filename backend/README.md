# CloudDesk Backend

NestJS 12 (Node.js, TypeScript, ESM) REST API di `/api/v1`. PostgreSQL lewat Drizzle ORM.
Modul: auth & RBAC, pengguna, departemen, tiket (siklus hidup, komentar, lampiran, riwayat),
SLA (jam kerja, pause, penjadwal), aset, basis pengetahuan, notifikasi, dashboard, laporan + CSV,
pengaturan, audit log. Referensi endpoint: [`../docs/api/API.md`](../docs/api/API.md).
Keputusan desain: [`../docs/architecture/DESIGN-DECISIONS.md`](../docs/architecture/DESIGN-DECISIONS.md).

## Menjalankan

```bash
# di root repo: docker compose up -d   (PostgreSQL)
npm install
cp .env.example .env            # Windows CMD: copy .env.example .env
# isi SEED_ADMIN_PASSWORD (dan SEED_DEMO_PASSWORD bila perlu) di .env
npm run db:migrate              # membuat 33 tabel + trigger append-only
npm run db:seed                 # izin, peran, status, prioritas, SLA default, 1 super admin
npm run db:seed:demo            # opsional: akun manager/technician/employee contoh
npm run start:dev               # http://localhost:8000/api/v1/health
```

Login pertama: `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`. Seed aman dijalankan ulang.
`db:seed:demo` ditolak saat `NODE_ENV=production`.

## Variabel lingkungan

Lihat `.env.example` (semua dengan komentar). Validasi di `src/config/env.validation.ts`;
aplikasi menolak start bila ada yang salah.

## Skrip

| Perintah | Fungsi |
|---|---|
| `npm run start:dev` | Watch mode |
| `npm run build` / `npm run start:prod` | Build dan jalankan `dist/` |
| `npm run lint` / `npm run format` | ESLint (termasuk `test/`) / Prettier |
| `npm test` | Uji unit (aturan jam kerja SLA, health) |
| `npm run test:e2e` | Uji fondasi dengan pool DB palsu |
| `npm run test:integration` | 45 uji terhadap PostgreSQL nyata (lihat di bawah) |
| `npm run db:generate` | `drizzle-kit generate` (setelah mengubah `schema.ts`) |
| `npm run db:migrate` | Terapkan migrasi (maju saja) |

## Uji integrasi

Memakai database terpisah yang **dikosongkan setiap kali dijalankan**; nama database wajib berakhiran `_test`.

```bash
# buat database sekali:  docker compose exec db psql -U clouddesk -c "create database clouddesk_test"
TEST_DATABASE_URL=postgresql://clouddesk:clouddesk_dev_password@localhost:5432/clouddesk_test npm run test:integration
```

Cakupan: login/CSRF/lockout/reset password, RBAC, alur tiket lengkap, penugasan paralel,
lampiran (magic byte), SLA (breach, pause/resume), aset (penugasan paralel, cakupan `view_own`),
pengetahuan, dashboard, laporan, ekspor CSV, pengaturan, trigger append-only.

## Keamanan singkat

Sesi di database (cookie HttpOnly, hanya hash SHA-256 disimpan), CSRF token + cek Origin, scrypt,
kunci akun 15 menit setelah 5 gagal, rate limit, helmet, validasi whitelist, upload dengan
whitelist ekstensi + cek magic byte, ekspor CSV anti formula-injection, audit log append-only.
Otorisasi sepenuhnya di backend.
