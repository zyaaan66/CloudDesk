# Laporan Integrasi CloudDesk

Tanggal: 2026-12-27. Semua angka di bawah berasal dari perintah yang benar-benar dijalankan.

## 1. Hasil audit

### Sumber A: `project-bolt-sb1` (UI)

- React 18 + Vite + TypeScript + Tailwind 3. **Seluruh aplikasi satu berkas** `App.tsx` (± 320 baris) dengan
  data dummy berupa array literal. Gaya hampir semuanya CSS kustom di `index.css` (± 47 KB), bukan kelas utilitas.
- `@supabase/supabase-js` terpasang tetapi tidak dipakai.
- Halaman: login-less shell, Dashboard, Tickets (+ detail, create, my/assigned/unassigned), Assets, Technicians,
  SLA, Knowledge, Reports, Users, Departments, Roles, Notifications, Audit, Settings, command palette,
  pemilih peran demo.

### Sumber B: `clouddesk-backend` (fondasi)

- NestJS 12 + Drizzle + PostgreSQL 16; 33 tabel, 41 izin, 4 peran (`super_admin`, `it_manager`, `technician`,
  `employee`); sesi cookie `cd_session` + CSRF (`X-CSRF-Token` + cek Origin); SLA jam kerja + penjadwal;
  audit log; unggah lampiran; ekspor CSV laporan.
- Frontend hanya halaman status (Next.js 16.5, `cacheComponents` aktif) dan `lib/api-client.ts` generik.
- Baseline sebelum perubahan apa pun: build, lint, 14 unit, 4 e2e, 45 integrasi **lulus**.
- Tidak ditemukan bug backend selama integrasi, jadi **tidak ada perubahan backend**.

## 2. Perubahan backend

**Tidak ada.** Pohon `backend/` identik dengan sumber B (selain berkas build/`node_modules` yang dikecualikan dari ZIP).

## 3. Modul terintegrasi dan endpoint yang dipakai

Izin = izin dari `/auth/me` yang memunculkan halaman/aksi (UX saja; backend tetap penegak).

| Halaman (rute) | Izin | Endpoint |
|---|---|---|
| Login (`/login`) | publik | `POST /auth/login`, `GET /auth/me`, `POST /auth/logout` |
| Dashboard (`/dashboard`) | `dashboard.view` | `GET /dashboard/overview`, `/dashboard/ticket-trends`, `GET /tickets` |
| Daftar tiket (`/tickets`, `?view=my|assigned|unassigned`, `?assignee=`) | `tickets.view` | `GET /tickets` (filter `search,status,priority_id,requester_id,assignee_id,unassigned,page`), `GET /ticket-priorities` |
| Buat tiket (`/tickets/new`) | `tickets.create` | `POST /tickets`, `POST /tickets/:id/attachments`, `GET /ticket-categories`, `/ticket-priorities`, `GET /users` (atas nama orang lain) |
| Detail tiket (`/tickets/[id]`) | `tickets.view` | `GET/PUT /tickets/:id`, `POST assign/unassign/resolve/close/reopen/cancel`, `PATCH status`, `POST sla/pause`, `sla/resume`, komentar (`GET/POST`), `GET history`, lampiran (`GET/POST/DELETE`, `download`), `GET /technicians` |
| Aset (`/assets`) | `assets.view` / `assets.view_own` | `GET/POST /assets`, `GET/PUT /assets/:id`, `PATCH status`, `POST assign`, `POST return`, `GET assignments`, `GET/POST maintenance`, `GET /asset-categories`, `GET /dashboard/overview` |
| Teknisi (`/technicians`, `?view=performance`) | `users.view` | `GET /technicians`, `GET /reports/technicians` |
| SLA (`/sla`) | `sla.view` | `GET /sla/policies`, `PUT /sla/policies/:id`, `GET /sla/tracking?breached=true`, `GET /dashboard/sla-performance`, `GET /dashboard/overview` |
| Knowledge (`/knowledge`) | `knowledge.view` | `GET /knowledge/articles` (+`/:id`), `/knowledge/categories`, `POST/PUT/DELETE` artikel, `PATCH publish/archive`, `POST /knowledge/categories` |
| Laporan (`/reports`) | `reports.view` | `GET /reports/tickets`, `/reports/departments`, `/reports/technicians`, `GET /reports/export` (CSV), `GET /dashboard/ticket-trends`, `/dashboard/ticket-statistics`, `/dashboard/overview`, `GET /departments`, `/technicians` |
| Pengguna (`/users`) | `users.view` | `GET/POST /users`, `PUT /users/:id`, `PATCH status`, `PUT roles`, `PUT department`, `DELETE`, `GET /roles`, `GET /departments` |
| Departemen (`/departments`) | `departments.view` | `GET/POST /departments`, `PUT/DELETE /departments/:id`, `GET /users` |
| Peran (`/roles`) | `roles.view` | `GET /roles`, `GET /permissions`, `PUT /roles/:id/permissions` |
| Notifikasi (`/notifications`, lonceng topbar) | semua pengguna masuk | `GET /notifications`, `GET unread-count`, `PATCH :id/read`, `PATCH read-all`, `DELETE :id` |
| Audit (`/audit`) | `audit_logs.view` | `GET /audit-logs` |
| Pengaturan (`/settings`, `?section=categories|priority`) | `settings.view` / `categories.manage` | `GET /settings`, `PUT /settings/:key`, kategori tiket/aset (`GET/POST/PUT/DELETE`), `GET /ticket-priorities` |
| Menu profil (topbar) | semua | `PUT /auth/password`, `POST /auth/logout` |
| Pencarian cepat (Ctrl+K) | `tickets.view`, `assets.view` | `GET /tickets?search=`, `GET /assets?search=` |

Setiap halaman memiliki skeleton pemuatan, keadaan kosong, keadaan error dengan "Try again" (403 menampilkan
panel akses ditolak), toast hasil aksi, validasi form (client + pemetaan galat 422 dari server), UI yang peka izin,
dan muat ulang data setelah mutasi.

## 4. Perbedaan dari desain Sumber A (semuanya karena backend nyata)

- **Status tiket:** dropdown inline diganti tombol aksi sesuai `allowed_actions`.
- **Role switcher demo** dihapus; diganti menu profil (peran nyata, ganti password, keluar).
- **Badge "DEMO"** dihapus dari sidebar.
- **Kartu workspace** di sidebar menampilkan departemen dan peran pengguna (backend tidak punya nama organisasi).
- **Lampiran:** teks batas ukuran menampilkan 5 MB (nilai `MAX_UPLOAD_MB` backend), bukan 10 MB.
- **Teknisi:** kartu menampilkan departemen, tiket terbuka, ditugaskan, selesai, dan "share of team workload"
  (tiket terbuka dibanding teknisi terbanyak). Spesialisasi, status ketersediaan, dan kapasitas tidak ada di backend.
- Gaya, tata letak, warna, badge, modal, grafik, animasi, dan breakpoint responsif dipertahankan: CSS Source A
  disalin tanpa perubahan (`styles/clouddesk.css`), hanya direktif Tailwind 3 dibuang dan ditambah kompatibilitas
  Tailwind 4 (warna border bawaan, kursor tombol) di `globals.css`. Gaya baru (skeleton, error, login) ada di
  `extras.css` dan tidak mengubah aturan yang ada.

## 5. Celah yang diketahui (tidak dipalsukan di UI)

| Area | Celah |
|---|---|
| Teknisi | Tidak ada spesialisasi, ketersediaan, atau kapasitas kerja di backend. |
| Tiket | Tidak ada filter "sudah ditugaskan (siapa saja)"; sidebar manajer tidak punya "Assigned Tickets". Tidak ada pemilih aset saat buat/ubah tiket (backend menerimanya via `asset_id`, UI belum). Filter `overdue` dan departemen belum dipakai di daftar. |
| Dashboard | Tidak ada agregat "at risk"; kartu SLA menampilkan kepatuhan, overdue, dan total saja. `dashboard/recent-activities` dan `dashboard/asset-statistics` punya service tetapi belum dipakai di UI. |
| Laporan | Tidak ada CSAT, waktu respons pertama agregat, atau reopen rate. Tren dan kategori dari `/dashboard/*` tidak ikut filter departemen/teknisi (backend tidak menyediakan filternya); kategori teratas = seluruh waktu. |
| Knowledge | Tidak ada jumlah dilihat/suara membantu. Ikon artikel dipilih dari id kategori (hanya tampilan). |
| Pengguna | Tidak ada Employee ID dan status "Invited". Tidak ada alur reset password oleh admin di UI. |
| Pengaturan | Backend hanya punya 2 setelan (`ticket.reopen_window_days`, ambang peringatan SLA). Nama workspace, zona waktu, tampilan tiket bawaan, dan toggle notifikasi desain lama tidak ada backend-nya, jadi tidak ditampilkan; catatan ditaruh di UI. |
| Auth | Backend punya forgot/reset password tetapi tanpa email; UI login tanpa tautan itu. |
| Kalender bisnis | `GET /business-calendars` ada di service, belum ada UI pengelolaan. |
| Kualitas data API | Endpoint laporan dan `recent-activities` memakai SQL mentah: id berupa string, timestamp format Postgres. Ditangani di `parseApiDate`; tidak mengubah backend. |

## 6. Hasil pengujian

Semua dijalankan dari salinan bersih (`npm ci`), PostgreSQL 16 native (bukan Docker).

| Pemeriksaan | Perintah | Hasil |
|---|---|---|
| Backend build | `npm run build` | lulus |
| Backend lint | `npm run lint` | 0 masalah |
| Backend unit | `npm test` | 14 / 14 |
| Backend e2e | `npm run test:e2e` | 4 / 4 |
| Backend integrasi | `npm run test:integration` | 45 / 45 |
| Frontend typecheck | `npm run typecheck` | lulus |
| Frontend lint | `npm run lint` | 0 masalah |
| Frontend build produksi | `npm run build` | lulus; 20 rute |
| Integrasi hidup API + frontend | `docs/verification/integration-check.mjs` | **71 / 71** |

Cakupan 71 pemeriksaan hidup: login seed; cookie `cd_session` HttpOnly SameSite=Lax; token tidak ada di body;
login salah → 401; kosong → 422 dengan galat per kolom; pemulihan sesi dari cookie saja; tanpa cookie → 401;
POST tanpa `X-CSRF-Token` → 403 dan dengan token → 201; employee → `/audit-logs` dan `/users` 403; technician dan
it_manager → `/roles` 403; jumlah izin berbeda per peran (employee 10, technician 14, it_manager 26,
super_admin 41); buat tiket (`CD-2026-000004`, `open/high/on_track`); `allowed_actions` berbeda per peran;
assign oleh manajer, ditolak untuk employee; transisi `assigned → in_progress`; transisi tak sah ditolak (422);
komentar; resolve (SLA `met`); close oleh pemohon; riwayat; employee hanya melihat tiketnya; filter unassigned;
dashboard (overview, tren, statistik); notifikasi + unread-count + read-all; laporan 200 untuk manajer dan 403 untuk
employee; kebijakan SLA; setelan; aset; artikel hanya terbit untuk employee; logout lalu cookie lama ditolak;
CORS preflight mengizinkan kredensial dan `X-CSRF-Token`; akses URL langsung ke 17 rute frontend.

### Batas verifikasi

- Tidak ada browser di sandbox: tampilan visual dan interaksi klik tidak diuji mata/otomasi browser.
- Tidak ada tes otomatis frontend.
- Docker Compose dan Windows 11 belum dicoba.
- Basis data pengembangan di sandbox diisi data uji oleh skenario di atas. Basis data Anda tidak disentuh dan
  tidak ada reset atau penghapusan data dilakukan.
