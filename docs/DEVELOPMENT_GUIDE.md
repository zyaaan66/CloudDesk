# Panduan Pengembangan CloudDesk

Panduan menjalankan CloudDesk di mesin lokal (Windows + VS Code). Semua berjalan gratis dan lokal; Supabase baru dipakai di Stage 13.

## 1. Prasyarat

| Alat | Versi | Catatan |
|---|---|---|
| Node.js | **22.13 atau lebih baru** (disarankan 22 LTS terbaru) | ESLint 10 mensyaratkan `^22.13`. Cek: `node -v` |
| npm | bawaan Node | |
| Docker Desktop | terbaru, backend WSL2 | harus **berjalan** sebelum `docker compose` |
| Git | terbaru | |

Ekstensi VS Code yang berguna: Container Tools, PostgreSQL (untuk melihat isi database).

## 2. Menjalankan pertama kali

Dari root proyek (`C:\Users\MSI KATANA\Projects\clouddesk`):

```powershell
# 1. Salin file env (file .env tidak pernah di-commit)
copy .env.example .env
copy backend\.env.example backend\.env
copy frontend\.env.example frontend\.env.local

# 2. Jalankan PostgreSQL
docker compose up -d
docker compose ps          # tunggu status "healthy"

# 3. Pasang dependensi
cd backend ; npm install ; cd ..
cd frontend ; npm install ; cd ..

# 4. Jalankan backend (terminal 1)
cd backend ; npm run start:dev

# 5. Jalankan frontend (terminal 2)
cd frontend ; npm run dev
```

- Frontend: http://localhost:3000
- API health: http://localhost:8000/api/v1/health

Jika halaman depan menampilkan **API Operational** dan **Database Connected**, fondasi sudah benar.

Password di `.env` (root) dan `DATABASE_URL` di `backend/.env` harus sama.

## 3. Perintah yang sering dipakai

| Lokasi | Perintah | Fungsi |
|---|---|---|
| root | `docker compose up -d` | Jalankan PostgreSQL |
| root | `docker compose stop` | Hentikan, data tetap ada |
| root | `docker compose down` | Hapus container, data (volume) tetap ada |
| root | `docker compose down -v` | **Hapus container DAN semua data database** |
| root | `docker compose logs -f postgres` | Lihat log database |
| backend | `npm run start:dev` | API mode watch |
| backend | `npm run lint` | ESLint |
| backend | `npm test` | Unit test |
| backend | `npm run test:e2e` | E2E test (tidak butuh database sungguhan) |
| backend | `npm run build` | Build produksi |
| frontend | `npm run dev` | Next.js dev server |
| frontend | `npm run lint` | ESLint |
| frontend | `npm run typecheck` | Pengecekan tipe TypeScript |
| frontend | `npm run build` | Build produksi |

## 4. Menghubungkan ekstensi PostgreSQL di VS Code

| Field | Nilai |
|---|---|
| Host | `localhost` |
| Port | `5432` (atau `5433` jika Anda mengubahnya) |
| Database | `clouddesk` |
| User | `clouddesk` |
| Password | isi `POSTGRES_PASSWORD` dari file `.env` |

Jangan menyimpan password di file proyek yang di-commit.

## 5. Hal yang perlu diketahui tentang volume database

`POSTGRES_USER`, `POSTGRES_PASSWORD`, dan `POSTGRES_DB` **hanya dipakai saat volume dibuat pertama kali**. Mengubahnya di `.env` setelahnya tidak mengubah database yang sudah ada. Jika Anda ingin mengulang dari nol (dan siap kehilangan data): `docker compose down -v`, lalu `docker compose up -d`.

## 6. Troubleshooting

**Port 5432 sudah dipakai** (misalnya PostgreSQL yang terpasang di Windows)
Ubah `POSTGRES_PORT=5433` di `.env` root, ubah port pada `DATABASE_URL` di `backend/.env` menjadi `5433`, lalu `docker compose up -d` lagi.

**`docker compose` error "Set POSTGRES_PASSWORD in the root .env file"**
File `.env` di root belum dibuat. Salin dari `.env.example`.

**Docker tidak jalan / "cannot connect to the Docker daemon"**
Buka Docker Desktop dan tunggu sampai statusnya running.

**Health menampilkan 503 / "Database Unavailable"**
Cek `docker compose ps` (harus healthy), lalu pastikan password dan port di `backend/.env` cocok dengan `.env` root.

**Backend gagal start dengan "Environment validation failed"**
`backend/.env` belum ada atau ada variabel yang kosong. Bandingkan dengan `backend/.env.example`.

**Frontend menampilkan "Unreachable"**
Backend belum jalan, atau `NEXT_PUBLIC_API_URL` di `frontend/.env.local` salah. Restart `npm run dev` setelah mengubah file env.

**Error CORS di browser**
Buka frontend lewat `http://localhost:3000`, bukan `127.0.0.1:3000`. Backend hanya mengizinkan origin yang sama persis dengan `FRONTEND_URL`.

**Git: "too many active changes"**
Biasanya `node_modules` ikut terhitung. Cek dengan `git check-ignore -v backend/node_modules`. Jika tidak ada keluaran, `.gitignore` belum benar.

**Mematikan telemetri Next.js (opsional)**
`npx next telemetry disable`

## 7. Konvensi commit

Conventional commits, satu commit per perubahan yang koheren:

`feat(scope): ...`, `fix(scope): ...`, `chore(scope): ...`, `docs: ...`, `test(scope): ...`

Jangan commit file `.env`, `node_modules`, `dist`, `.next`. Hanya `.env.example` yang boleh masuk repo.

## 8. Database, seed, dan uji integrasi (backend lengkap)

Setelah `docker compose up -d` dan `npm install` di `backend`:

```bash
npm run db:migrate     # terapkan migrasi
npm run db:seed        # butuh SEED_ADMIN_PASSWORD di backend/.env
npm run db:seed:demo   # opsional, akun contoh
npm run test:integration   # butuh database *_test, lihat backend/README.md
```

Setelah mengubah `src/database/schema.ts` jalankan `npm run db:generate`; `drizzle-kit` membaca
`DATABASE_URL` dari `.env`. Trigger append-only (`audit_logs`, `ticket_histories`) ada di migrasi
`0001` yang ditulis tangan, jangan dihapus. Referensi endpoint: `docs/api/API.md`.
