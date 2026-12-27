# CloudDesk

Platform IT Service Management (ITSM): tiket, aset IT, SLA, basis pengetahuan, laporan, dan audit.
Satu proyek full-stack: **Next.js 16** (frontend) + **NestJS 12** (API) + **PostgreSQL 16** (Drizzle ORM).

**Status:** frontend terhubung ke API nyata untuk semua modul. Ringkasan hasil dan celah yang diketahui:
[docs/INTEGRATION_REPORT.md](docs/INTEGRATION_REPORT.md). Catatan serah terima: [HANDOVER.md](HANDOVER.md).

## Teknologi

| Lapisan  | Teknologi                                                          |
| -------- | ------------------------------------------------------------------ |
| Frontend | Next.js 16 App Router, React 19, Tailwind CSS 4, TypeScript         |
| Backend  | NestJS 12, REST di `/api/v1`, sesi cookie + CSRF + RBAC             |
| Database | PostgreSQL 16 lewat Drizzle ORM (migrasi + seed)                    |
| Lokal    | Docker Compose (hanya PostgreSQL)                                   |

## Prasyarat (Windows 11 + VS Code + Docker Desktop)

- Node.js 22 LTS dan npm
- Docker Desktop (harus berjalan; backend WSL2 dianjurkan)
- Git, VS Code

## Mulai cepat

Perintah di bawah memakai PowerShell di terminal VS Code (`` Ctrl+` ``).

```powershell
# 1. File environment
Copy-Item .env.example .env
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env.local
```

Edit file yang baru dibuat:

- `.env` (root): isi `POSTGRES_PASSWORD`.
- `backend\.env`: samakan password pada `DATABASE_URL` dengan `POSTGRES_PASSWORD`, lalu isi
  `SEED_ADMIN_PASSWORD` (dan `SEED_DEMO_PASSWORD` bila ingin akun demo). Gunakan password sendiri,
  minimal 10 karakter berisi huruf dan angka.
- `frontend\.env.local`: biasanya tidak perlu diubah.

```powershell
# 2. Database
docker compose up -d
docker compose ps                # tunggu STATUS = healthy

# 3. Backend (terminal 1)
cd backend
npm install
npm run db:migrate               # membuat tabel
npm run db:seed                  # data master + akun admin
npm run db:seed:demo             # opsional: manager/technician/employee@clouddesk.local
npm run start:dev                # http://localhost:8000/api/v1/health

# 4. Frontend (terminal 2)
cd frontend
npm install
npm run dev                      # http://localhost:3000
```

Buka http://localhost:3000 dan masuk dengan akun hasil seed:

| Akun                         | Peran        | Password            |
| ---------------------------- | ------------ | ------------------- |
| `SEED_ADMIN_EMAIL` (default `admin@clouddesk.local`) | Super Admin | `SEED_ADMIN_PASSWORD` |
| `manager@clouddesk.local`    | IT Manager   | `SEED_DEMO_PASSWORD` |
| `technician@clouddesk.local` | Technician   | `SEED_DEMO_PASSWORD` |
| `employee@clouddesk.local`   | Employee     | `SEED_DEMO_PASSWORD` |

Tidak ada password akun bawaan di repositori (hanya placeholder database di `.env.example`). Akun demo hanya untuk pengembangan (ditolak di production).

## Variabel environment

| File | Variabel | Keterangan |
| ---- | -------- | ---------- |
| `.env` | `POSTGRES_USER/PASSWORD/DB/PORT` | Dipakai `docker-compose.yml`. Ubah `POSTGRES_PORT` (mis. 5433) bila 5432 sudah terpakai. |
| `backend\.env` | `DATABASE_URL` | Harus cocok dengan nilai di `.env` root. |
| | `FRONTEND_URL` | Origin yang diizinkan CORS dan pemeriksaan CSRF (`http://localhost:3000`). |
| | `COOKIE_SAMESITE`, `SESSION_TTL_HOURS` | `lax` cukup untuk localhost; `none` hanya untuk deploy lintas-situs (wajib HTTPS). |
| | `SEED_*` | Hanya dipakai perintah seed. |
| `frontend\.env.local` | `NEXT_PUBLIC_API_URL` | `http://localhost:8000/api/v1`. Ditanam saat build; ubah lalu build ulang. |

## Pengujian

```powershell
# Backend
cd backend
npm run build
npm run lint
npm test                         # unit (14)
npm run test:e2e                 # e2e fondasi (4)
npm run test:integration         # integrasi (45), butuh PostgreSQL berjalan

# Frontend
cd frontend
npm run typecheck
npm run lint
npm run build                    # set NEXT_PUBLIC_API_URL dulu (ditanam ke bundle)

# Integrasi hidup (API :8000 dan frontend :3000 harus berjalan, database sudah di-seed demo)
$env:ADMIN_PASSWORD="..."; $env:DEMO_PASSWORD="..."
node docs/verification/integration-check.mjs
```

Uji integrasi backend memakai database terpisah; lihat `backend/test/integration` dan
[docs/DEVELOPMENT_GUIDE.md](docs/DEVELOPMENT_GUIDE.md). Skrip `integration-check.mjs` membuat beberapa
tiket dan notifikasi, jadi jalankan di database pengembangan, bukan data nyata.

## Struktur repositori

```text
CloudDesk/
├── frontend/        Next.js (lihat frontend/README.md)
├── backend/         NestJS API, migrasi Drizzle, seed, tes
├── docs/            INTEGRATION_REPORT.md, api/, architecture/, baseline/, verification/
├── docker-compose.yml
├── .env.example
├── README.md
└── HANDOVER.md
```

Urutan sumber kebenaran: kode backend > `HANDOVER.md` > `docs/architecture/DESIGN-DECISIONS.md` >
`docs/api/API.md`. Dokumen di `docs/baseline/` yang menyebut Laravel/MySQL/Sanctum sudah usang.

## Pemecahan masalah

| Gejala | Penyebab dan solusi |
| ------ | ------------------- |
| Login menampilkan "Can't reach the server" | API belum jalan atau `NEXT_PUBLIC_API_URL` salah. Cek http://localhost:8000/api/v1/health. Setelah mengubah `.env.local`, restart `npm run dev`. |
| Login berhasil tetapi langsung kembali ke /login | Cookie tidak terkirim. Pakai `localhost` di kedua sisi (jangan campur dengan `127.0.0.1`) dan pastikan `FRONTEND_URL` sama persis dengan alamat frontend. |
| Aksi (POST/PUT/DELETE) gagal 403 "Invalid or missing CSRF token" | `FRONTEND_URL` di `backend\.env` tidak cocok dengan origin browser, atau sesi baru dimulai ulang. Muat ulang halaman. |
| 429 Too Many Requests saat login | Pembatas laju: `AUTH_THROTTLE_LIMIT` per menit per IP. Tunggu satu menit. |
| `docker compose up` gagal / port 5432 dipakai | PostgreSQL Windows sudah memakai port itu. Set `POSTGRES_PORT=5433` di `.env` dan ubah port di `DATABASE_URL`. |
| `password authentication failed` | Password di `DATABASE_URL` berbeda dengan `POSTGRES_PASSWORD`. Bila volume sudah dibuat dengan password lama: `docker compose down -v` (menghapus data lokal; lakukan hanya bila boleh). |
| Build produksi jalan tetapi semua panggilan gagal "NEXT_PUBLIC_API_URL is not configured" | Variabel itu ditanam saat build. Atur sebelum build: `$env:NEXT_PUBLIC_API_URL="http://localhost:8000/api/v1"; npm run build`. (Mode `npm run dev` memakai nilai bawaan localhost.) |
| Upload lampiran ditolak | Batas default 5 MB (`MAX_UPLOAD_MB`) dan hanya gambar, PDF, TXT/LOG, CSV, DOC(X), XLS(X). |
| Halaman tertentu menampilkan "You don't have access" | Peran Anda tidak punya izin untuk modul itu. Izin berasal dari `/auth/me`; ubah di Roles & Permissions (Super Admin). |
| Line ending di Windows | `.gitattributes` sudah mengatur LF; jangan paksa CRLF pada file `.sh`/migrasi. |
