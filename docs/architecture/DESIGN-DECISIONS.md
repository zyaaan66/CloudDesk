# Keputusan Desain Backend (v1.1)

Dokumen ini mengunci keputusan yang masih terbuka di `docs/baseline/` supaya implementasi backend konsisten. Kalau ada yang ingin diubah, ubah di sini dulu, baru di kode.

## 1. Penyelarasan nama (skema v1.0 vs kontrak API v1.0)

| Topik | Keputusan |
|---|---|
| Judul tiket | kolom `title` (bukan `subject`) |
| Isi komentar | kolom `body` (bukan `comment`) |
| Tenggat respons | `first_response_due_at`, `first_response_breached_at` |
| Timestamp ganda di `sla_tracking` | `first_response_at` dan `resolved_at` dihapus dari `sla_tracking`; sumbernya `tickets` |
| Kode status | huruf kecil: `open`, `assigned`, `in_progress`, `pending`, `resolved`, `closed`, `cancelled` |
| Kode prioritas | kolom baru `ticket_priorities.code`: `critical`, `high`, `medium`, `low` |
| Kebijakan SLA bawaan | kolom `sla_policies.is_default` (hanya satu yang boleh `true`, dijaga index unik parsial) |

## 2. Porting ke PostgreSQL

- ID: `bigint generated always as identity`. Waktu: `timestamptz` (UTC). JSON: `jsonb`.
- Kolom VARCHAR bergaya enum dibuat `text` + CHECK constraint (lebih mudah diubah lewat migrasi).
- Aturan yang sebelumnya hanya "harus dijaga aplikasi" sekarang juga dijaga database:
  - satu assignment tiket aktif per tiket, satu assignment aset aktif per aset (index unik parsial)
  - satu SLA policy default
  - `audit_logs` dan `ticket_histories` tidak bisa di-UPDATE atau DELETE (trigger)
- Tabel tambahan di luar 30 tabel v1.0: `sessions`, `password_resets`, `ticket_counters`.
- Pencarian memakai `ILIKE`. Full-text (`tsvector`) ditunda sampai data nyata membutuhkannya.

## 3. Autentikasi (pengganti Sanctum)

- Sesi disimpan di tabel `sessions`; cookie `cd_session` berisi token acak, database hanya menyimpan hash SHA-256-nya.
- Cookie: `HttpOnly`, `SameSite=Lax` (bisa diubah lewat env), `Secure` di production. Tidak ada token di localStorage.
- CSRF: tiap sesi punya `csrf_token`, dikirim di body login dan `/auth/me`. Frontend menyimpannya di memori dan mengirim header `X-CSRF-Token` pada request POST/PUT/PATCH/DELETE. Header `Origin` juga dicek terhadap `FRONTEND_URL`.
- Password di-hash dengan `scrypt` bawaan Node (tanpa modul native, aman di Windows).
- Login: rate limit per IP, plus kunci akun 15 menit setelah 5 kali gagal berturut-turut.
- Reset password: token sekali pakai berlaku 1 jam. Tanpa layanan email (target Rp0), tautan reset dicetak ke log server hanya saat bukan production.

## 4. Permission dan scope

Format `module.action`. Scope ditentukan oleh permission, bukan oleh nama role.

| Permission | Arti |
|---|---|
| `tickets.view` | melihat tiket milik sendiri (sebagai pemohon atau assignee) |
| `tickets.view_all` | melihat semua tiket |
| `tickets.create`, `tickets.update` | membuat / mengubah info tiket |
| `tickets.assign` | assign, unassign, membuat tiket atas nama orang lain |
| `tickets.assignable` | boleh menjadi penerima assignment |
| `tickets.change_status` | mengubah status operasional (assignee atau staf `view_all`) |
| `tickets.resolve`, `tickets.close`, `tickets.reopen`, `tickets.cancel` | aksi lifecycle (pemohon hanya untuk tiket miliknya) |
| `tickets.comment`, `tickets.comment_internal`, `tickets.attachments` | komentar publik, catatan internal, lampiran |
| `sla.view`, `sla.manage`, `sla.pause` | lihat, atur kebijakan dan kalender, jeda/lanjut SLA |
| `assets.view`, `assets.view_own`, `assets.create`, `assets.update`, `assets.assign`, `assets.maintenance` | aset |
| `users.view/create/update/delete/assign_roles`, `roles.view`, `roles.manage` | pengguna dan RBAC |
| `departments.view`, `departments.manage`, `categories.manage` | master data |
| `knowledge.view`, `knowledge.manage` | knowledge base (manage juga melihat draft) |
| `dashboard.view`, `reports.view`, `reports.export`, `audit_logs.view`, `settings.view`, `settings.manage` | lainnya |

Pemetaan role ada di `backend/src/database/seed-data.ts` dan dijalankan oleh seed (idempoten, hanya menambah).

## 5. Lifecycle tiket

```
open ──assign──> assigned ──start──> in_progress <──> pending
  │                 │                     │
  └──cancel──> cancelled      resolve ──> resolved ──close──> closed
                                              └──reopen──> in_progress / open
```

- Perubahan manual lewat `PATCH /status` hanya: `assigned→in_progress`, `in_progress→pending`, `pending→in_progress`.
- `resolved`, `closed`, `cancelled`, reopen punya endpoint sendiri. `resolve` hanya dari `in_progress` dan wajib `resolution_summary`.
- `unassign` mengembalikan tiket ke `open`. `assign` pada tiket `open` mengubahnya ke `assigned`.
- Reopen: dari `resolved` kapan saja, dari `closed` selama jendela waktu `ticket.reopen_window_days` (default 7 hari). Tujuan: `in_progress` jika masih ada assignee, selain itu `open`. Alasan wajib. `resolved_at` dan `closed_at` dikosongkan; pelanggaran SLA yang sudah tercatat tidak dihapus.
- Pemohon boleh membatalkan hanya saat `open`. Staf boleh membatalkan saat `open/assigned/in_progress/pending`.
- Konflik state mengembalikan HTTP 409.

## 6. SLA

- **First response** = komentar publik pertama dari orang selain pemohon. Catatan internal dan perubahan status tidak dihitung. Jika tiket di-resolve tanpa komentar publik, waktu resolve dianggap respons pertama.
- Target (menit) dihitung sebagai **menit kerja** menurut kalender bisnis (zona waktu kalender, hari libur, jam kerja).
- **Jeda SLA tidak otomatis.** Pause hanya terjadi lewat `POST /tickets/{id}/sla/pause` (wajib alasan), atau saat status `pending` jika request menyertakan `pause_sla: true`. Pause yang masih terbuka otomatis ditutup saat tiket keluar dari `pending`, di-resolve, atau dibatalkan.
- Saat resume, tenggat digeser sebesar menit kerja yang terlewat selama jeda (`paused_minutes` mencatat totalnya).
- Pelanggaran dicatat sekali dan tidak dihapus. Pengecekan jalan tiap menit oleh scheduler internal (dan juga saat respons/resolve terjadi). Peringatan dikirim saat 80% waktu terpakai (`sla.warning_threshold_percent`).
- Mengubah prioritas tiket menghitung ulang tenggat dari `created_at`; mengubah kebijakan tidak mengubah SLA tiket yang sudah berjalan.

## 7. Aset

- Status: `available`, `assigned`, `maintenance`, `damaged`, `retired`. `assigned` hanya lewat endpoint assign. `retired` bersifat final.
- Assign hanya dari `available` dan tanpa assignment aktif (row lock + index unik parsial). Return menutup assignment, memperbarui `condition`, dan mengembalikan status ke `available` (atau `maintenance`/`damaged` bila dipilih).
- Aset yang sedang di-assign tidak bisa dipindah ke `maintenance`/`damaged`/`retired` sebelum dikembalikan.

## 8. Lain-lain

- Optimistic locking tidak dipakai di v1. Operasi berisiko race (assign, status, asset assign) memakai transaksi + `SELECT ... FOR UPDATE`.
- Nomor tiket: `CD-<tahun>-<6 digit>`, dari tabel `ticket_counters` (atomik).
- Lampiran: disimpan di folder privat `STORAGE_DIR` dengan nama acak, diunduh lewat endpoint terotorisasi. Whitelist ekstensi + MIME, cek magic bytes untuk format biner umum, batas ukuran lewat env.
- Scope data tiket: pemohon/assignee (tanpa `view_all`) atau semua (`view_all`). Scope per departemen belum dipakai di v1.
- Daftar pengaturan sistem yang diizinkan ada di kode (`settings.registry.ts`); rahasia tidak boleh disimpan di sana.
