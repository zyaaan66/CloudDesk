# HANDOVER — CloudDesk full-stack terintegrasi

Tanggal: 2026-12-27

## 1. Ringkasan

Dua sumber digabung menjadi satu proyek:

- **Fondasi:** `clouddesk-backend.zip` (NestJS 12 + PostgreSQL 16 + Drizzle + Next.js 16).
- **UI:** `project-bolt-sb1` (React + Vite, desain final, data dummy), dimigrasikan ke Next.js 16 / Tailwind 4.

Backend **tidak diubah sama sekali** (kode, skema, migrasi, seed, guard, penjadwal SLA, audit, tes).
Semua halaman membaca dan menulis lewat API nyata; tidak ada data dummy operasional. Laporan lengkap
(endpoint per halaman, celah, hasil tes): [docs/INTEGRATION_REPORT.md](docs/INTEGRATION_REPORT.md).

Urutan sumber kebenaran: kode backend > HANDOVER.md > `docs/architecture/DESIGN-DECISIONS.md` > `docs/api/API.md`.
Dokumen di `docs/baseline/` yang menyebut Laravel/MySQL/Sanctum/JWT sudah usang.

## 2. Hasil pemeriksaan (dijalankan nyata, PostgreSQL 16 di Linux, instalasi bersih `npm ci`)

| Pemeriksaan | Hasil |
|---|---|
| Backend `nest build` | lulus |
| Backend ESLint | 0 masalah |
| Backend unit / e2e / integrasi | 14 / 4 / 45 lulus |
| Frontend `typecheck` | lulus |
| Frontend ESLint | 0 masalah |
| Frontend `next build` | lulus, 20 rute |
| Integrasi hidup API + frontend produksi (`docs/verification/integration-check.mjs`) | 71 dari 71 lulus |

Yang diperiksa oleh 71 pemeriksaan itu: login seed, cookie `cd_session` HttpOnly, pemulihan sesi lewat `/auth/me`,
logout (cookie lama ditolak), login salah (401), validasi (422), CSRF (tanpa header = 403), 401/403 per peran,
izin berbeda per peran, buat tiket, assign, transisi status, komentar, resolve, close, visibilitas tiket,
dashboard, notifikasi (termasuk read-all), laporan, CORS preflight dengan `X-CSRF-Token`, dan akses URL
langsung ke 17 rute frontend.

## 3. Belum diverifikasi (jujur)

- **Tampilan di browser belum dilihat.** Sandbox tidak punya browser. Kerapian visual, animasi, dan
  responsif (CSS Source A disalin apa adanya + kompatibilitas Tailwind 4) belum diperiksa mata. Buka tiap
  halaman di Chrome/Edge sebelum dipakai klien, termasuk lebar ponsel.
- Interaksi klik (modal, form, dropdown) diuji lewat kontrak API, bukan lewat otomasi browser.
- **Tidak ada tes otomatis frontend** (unit/komponen/E2E browser). Cakupan frontend = typecheck, lint, build,
  dan skrip integrasi API.
- Docker Compose dan Windows 11 belum dicoba (uji memakai PostgreSQL native di Linux). Panduan Windows di
  README mengikuti struktur proyek, tetapi langkahnya belum dijalankan di Windows.
- Tidak ada layanan email: token reset password hanya ditulis ke log server; UI login sengaja tanpa tautan
  "lupa password".
- Lampiran disimpan di disk lokal (`STORAGE_DIR`). Penjadwal SLA berjalan di proses API; bila lebih dari satu
  instance, matikan di instance tambahan (`SLA_SCHEDULER_ENABLED=false`).

## 4. Keputusan integrasi penting

- **Aksi tiket mengikuti `allowed_actions` dari backend.** Dropdown status inline di desain lama diganti tombol
  aksi (Start work, Mark pending, Resolve, Close, Reopen, Cancel, Pause/Resume SLA, Assign) karena backend
  hanya mengizinkan transisi tertentu dan beberapa butuh alasan/ringkasan.
- **SLA tidak pernah dihitung di frontend.** Badge, tenggat, dan donut hanya menampilkan nilai dari backend.
- **Izin dari `/auth/me`** menentukan sidebar, akses halaman, dan tombol. Role switcher demo dihapus; topbar
  memiliki menu profil (peran, ganti password, keluar). Halaman tanpa izin menampilkan panel "no access"
  (tidak mengalihkan, sehingga tidak ada loop).
- **CSRF** hanya di memori (`setCsrfToken`), dikirim sebagai `X-CSRF-Token` pada POST/PUT/PATCH/DELETE.
  Satu callback 401 di `AuthProvider` mengakhiri sesi sekali lalu menuju `/login?next=...`; jaringan mati
  tidak dianggap logout.
- Beberapa endpoint SQL mentah (laporan, `dashboard/recent-activities`) mengembalikan id string dan timestamp
  Postgres non-ISO. `parseApiDate` di `lib/format.ts` menormalkannya; backend sengaja tidak disentuh.
- Rute tambahan `/tickets/new` (halaman Create Ticket desain lama). Tampilan sidebar "My Tickets", "Assigned",
  "Unassigned" memakai `/tickets?view=...`; "Categories" memakai `/settings?section=categories`;
  "Technician Performance" memakai `/technicians?view=performance`.

## 5. Cara menjalankan

Lihat [README.md](README.md). Singkatnya: salin 3 file `.env`, `docker compose up -d`, di `backend`:
`npm install`, `npm run db:migrate`, `npm run db:seed` (+ `db:seed:demo`), `npm run start:dev`; di `frontend`:
`npm install`, `npm run dev`.

## 6. Langkah berikut yang disarankan

1. Periksa semua halaman secara visual di browser (desktop dan ponsel) dan laporkan selisih dari desain.
2. Tambah tes frontend (Vitest untuk `api-client`/mappers, Playwright untuk alur login → buat tiket).
3. Tutup celah di bagian 3 laporan integrasi bila fitur itu memang dibutuhkan (mis. spesialisasi teknisi,
   penghitung view artikel, pengaturan notifikasi, filter "assigned (any)" pada tiket).
