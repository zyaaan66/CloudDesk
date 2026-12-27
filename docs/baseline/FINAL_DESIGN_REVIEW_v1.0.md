# CLOUDDESK
## STAGE 2.4 — FINAL DESIGN REVIEW & IMPLEMENTATION READINESS

**Dokumen:** Architecture & Design Validation  
**Versi:** 1.0  
**Status:** Final Design Review  
**Tujuan:** Memastikan kesiapan implementasi Stage 3.

---

# 1. Design Review Objectives

Pemeriksaan dilakukan terhadap empat komponen utama:

1. Database Entity Relationship Design.
2. Detailed Database Schema.
3. REST API Contract.
4. Business Logic & Security Rules.

Prinsip pemeriksaan:

- Tidak membuat ulang arsitektur yang sudah disepakati.
- Menghindari duplikasi data.
- Menjaga konsistensi relasi database.
- Memastikan setiap operasi penting memiliki aturan bisnis.
- Menghindari kompleksitas yang belum diperlukan untuk versi pertama.
- Memastikan seluruh rancangan dapat diimplementasikan dengan biaya Rp0 selama development lokal.

# 2. Final Architecture Validation

## 2.1 Technology Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js |
| Language | TypeScript |
| UI | React |
| Styling | Tailwind CSS |
| Backend | Laravel |
| API | REST API |
| API Version | v1 |
| Database | MySQL 8+ |
| Authentication | Laravel Sanctum |
| API Testing | Postman |
| API Documentation | OpenAPI |
| Version Control | Git & GitHub |
| Local Environment | Docker |

Status: APPROVED.

## 2.2 Application Structure

```text
clouddesk/
├── frontend/
│   ├── app/
│   ├── components/
│   ├── features/
│   ├── hooks/
│   ├── lib/
│   ├── services/
│   ├── types/
│   └── public/
│
├── backend/
│   ├── app/
│   │   ├── Http/
│   │   │   ├── Controllers/
│   │   │   ├── Requests/
│   │   │   └── Resources/
│   │   ├── Models/
│   │   ├── Policies/
│   │   ├── Services/
│   │   └── Support/
│   ├── database/
│   │   ├── migrations/
│   │   ├── seeders/
│   │   └── factories/
│   ├── routes/
│   └── tests/
│
├── docs/
│   ├── architecture/
│   ├── database/
│   ├── api/
│   └── testing/
│
├── docker/
├── docker-compose.yml
└── README.md
```

Catatan: Struktur direktori ini merupakan target organisasi kode. Direktori akan dibuat secara bertahap sesuai kebutuhan, bukan seluruhnya harus diisi sejak awal.

# 3. Database Consistency Audit

## 3.1 Primary Key & Foreign Key

Keputusan final:

- Primary key menggunakan BIGINT UNSIGNED.
- Foreign key harus memiliki tipe yang sesuai dengan primary key tujuan.
- Seluruh tabel menggunakan InnoDB.
- Character set menggunakan utf8mb4.
- Foreign key constraint wajib ditentukan secara eksplisit.
- Index ditambahkan pada foreign key dan kolom yang sering digunakan untuk pencarian.

Status: APPROVED.

## 3.2 Ticket Assignment Consistency

Terdapat dua sumber informasi yang memiliki fungsi berbeda:

**tickets.assignee_id**
- Menyimpan technician yang sedang bertanggung jawab atas tiket.
- Digunakan untuk query daftar tiket berdasarkan technician.

**ticket_assignments**
- Menyimpan riwayat penugasan.
- Menyimpan siapa yang ditugaskan, kapan ditugaskan, dan kapan penugasan berakhir.

Aturan final:

1. Satu tiket hanya memiliki satu assignment aktif.
2. Assignment aktif ditandai dengan `unassigned_at IS NULL`.
3. `tickets.assignee_id` harus sesuai dengan technician pada assignment aktif.
4. Assign dan unassign harus menggunakan database transaction.
5. Operasi assignment harus menggunakan row locking untuk mencegah konflik request bersamaan.
6. Perubahan assignment wajib membuat ticket history dan audit log.

Jika tiket belum memiliki technician, `tickets.assignee_id` bernilai NULL dan tidak ada assignment aktif.

Status: APPROVED WITH IMPLEMENTATION RULES.

## 3.3 Asset Assignment Consistency

**assets**
- Menyimpan informasi utama asset.

**asset_assignments**
- Menyimpan riwayat pengguna yang menerima asset.

Aturan final:

1. Satu asset hanya boleh memiliki satu assignment aktif.
2. Assignment aktif memiliki `returned_at IS NULL`.
3. Asset tidak boleh di-assign kembali sebelum assignment sebelumnya ditutup.
4. Assign dan return harus menggunakan database transaction.
5. Pemeriksaan assignment aktif dilakukan dengan row locking.
6. Riwayat assignment tidak dihapus ketika asset dikembalikan.

Status: APPROVED.

## 3.4 Ticket Lifecycle Timestamp

Ditemukan potensi duplikasi timestamp antara tabel `tickets` dan `sla_tracking`.

Keputusan final:

| Timestamp | Sumber Utama |
|---|---|
| created_at | tickets |
| first_response_at | tickets |
| resolved_at | tickets |
| closed_at | tickets |
| first_response_due_at | sla_tracking |
| resolution_due_at | sla_tracking |
| first_response_breached_at | sla_tracking |
| resolution_breached_at | sla_tracking |

Dengan demikian:

- `tickets.first_response_at` menjadi sumber waktu respons pertama.
- `tickets.resolved_at` menjadi sumber waktu penyelesaian.
- `sla_tracking` menyimpan target, tenggat waktu, pelanggaran, dan informasi perhitungan SLA.
- API SLA dapat menggabungkan informasi dari kedua tabel saat mengembalikan data.

Jangan membuat dua kolom berbeda yang menyimpan peristiwa yang sama tanpa kebutuhan yang jelas.

Status: APPROVED.

## 3.5 SLA Tracking Consistency

Aturan final:

1. Satu tiket memiliki satu record SLA tracking pada versi pertama.
2. `sla_tracking.ticket_id` memiliki unique constraint.
3. Policy yang digunakan disimpan di `sla_tracking.sla_policy_id`.
4. Perubahan policy di masa depan tidak boleh secara otomatis mengubah SLA tiket yang sudah berjalan.
5. Pause dan resume harus mencatat alasan serta timestamp.
6. Perhitungan deadline memperhitungkan business calendar.
7. SLA breach harus tetap tercatat meskipun tiket kemudian diselesaikan.

Status: APPROVED.

## 3.6 Business Calendar Validation

Aturan final:

- Satu kalender dapat memiliki konfigurasi untuk setiap hari dalam seminggu.
- Kombinasi `business_calendar_id` dan `day_of_week` harus unik.
- Exception kalender tidak boleh memiliki tanggal duplikat pada kalender yang sama.
- Hari kerja harus memiliki jam operasional yang valid.
- Hari libur dapat memiliki jam operasional NULL.
- Jam operasional selesai harus lebih besar daripada jam mulai.
- Zona waktu kalender disimpan secara eksplisit.
- Timestamp transaksi disimpan dalam UTC.

Status: APPROVED.

## 3.7 Role & Permission Consistency

Database menggunakan relasi many-to-many:

- users ↔ roles melalui `role_user`.
- roles ↔ permissions melalui `permission_role`.

Keputusan final:

- Satu pengguna dapat memiliki lebih dari satu role.
- Permission efektif pengguna merupakan gabungan permission dari role yang dimilikinya.
- Backend harus memeriksa permission dan data scope.
- Frontend hanya menggunakan permission untuk menyesuaikan navigasi dan tampilan.
- Frontend tidak menjadi lapisan keamanan utama.

Status: APPROVED.

## 3.8 Soft Delete & Historical Data

Keputusan:

| Entity | Soft Delete |
|---|---|
| Users | Ya |
| Tickets | Ya, dengan aturan khusus |
| Assets | Ya |
| Ticket Histories | Tidak |
| Ticket Assignments | Tidak |
| Asset Assignments | Tidak |
| Audit Logs | Tidak |
| SLA Pauses | Tidak |

Data historis tidak boleh hilang hanya karena data utama dinonaktifkan.

Penghapusan data yang memiliki relasi operasional harus menggunakan validasi backend.

Status: APPROVED.

# 4. API Contract Consistency Audit

## 4.1 API Versioning

Semua endpoint menggunakan:

```text
/api/v1
```

Tidak boleh ada endpoint bisnis yang tidak mengikuti versioning tersebut.

Status: APPROVED.

## 4.2 Response Format

Format sukses:

```json
{
  "success": true,
  "message": "Operation successful.",
  "data": {}
}
```

Format error:

```json
{
  "success": false,
  "message": "The request could not be processed.",
  "errors": null
}
```

Validation error menggunakan HTTP 422.

Status: APPROVED.

## 4.3 Authentication

Sanctum SPA Cookie Authentication menjadi mekanisme autentikasi resmi.

Ketentuan:

- Session berbasis cookie.
- CSRF protection aktif.
- CORS menggunakan allowlist.
- Tidak menyimpan token sensitif di localStorage.
- Endpoint yang memerlukan autentikasi wajib dilindungi middleware.

Status: APPROVED.

## 4.4 Authorization

Setiap endpoint harus mempunyai aturan authorization.

Contoh:

| Endpoint | Permission |
|---|---|
| GET /tickets | tickets.view |
| POST /tickets | tickets.create |
| POST /tickets/{id}/assign | tickets.assign |
| POST /tickets/{id}/resolve | tickets.resolve |
| GET /assets | assets.view |
| POST /assets/{id}/assign | assets.assign |
| GET /audit-logs | audit_logs.view |

Permission hanyalah satu bagian dari authorization. Backend juga wajib memeriksa kepemilikan data, department scope, assignment, dan aturan operasional yang relevan.

Status: APPROVED.

# 5. Business Logic Validation

## 5.1 Ticket Creation

Ketika tiket dibuat, backend harus:

1. Memvalidasi input.
2. Mengidentifikasi requester dari session.
3. Membuat ticket number yang unik.
4. Menetapkan initial status.
5. Memilih SLA policy.
6. Membuat SLA tracking.
7. Membuat ticket history.
8. Membuat audit log.

Operasi yang saling bergantung harus menggunakan transaction.

## 5.2 Ticket Assignment

Ketika tiket di-assign:

1. Validasi technician.
2. Periksa status tiket.
3. Periksa permission.
4. Kunci data tiket.
5. Tutup assignment aktif sebelumnya jika proses reassignment diperbolehkan.
6. Buat assignment baru.
7. Perbarui `tickets.assignee_id`.
8. Catat history dan audit log.
9. Commit transaction.

## 5.3 Ticket Resolution

Ketika tiket diselesaikan:

1. Validasi status saat ini.
2. Periksa permission.
3. Tetapkan `tickets.resolved_at`.
4. Perbarui status.
5. Catat history.
6. Perbarui informasi SLA yang relevan.
7. Catat audit log.

Timestamp penyelesaian tidak boleh ditetapkan langsung oleh frontend.

## 5.4 Asset Assignment

Ketika asset di-assign:

1. Validasi asset.
2. Validasi pengguna penerima.
3. Periksa status asset.
4. Kunci data asset.
5. Pastikan tidak ada assignment aktif.
6. Buat assignment record.
7. Perbarui status asset.
8. Catat audit log.

## 5.5 SLA Calculation

SLA harus memperhitungkan:

- Prioritas tiket.
- SLA policy.
- Business calendar.
- Jam kerja.
- Hari libur.
- SLA pause.
- First response.
- Resolution deadline.

Semua perhitungan deadline dijalankan oleh backend.

# 6. Security Readiness

Checklist:

- [ ] Sanctum dikonfigurasi dengan benar.
- [ ] CSRF protection diuji.
- [ ] CORS allowlist ditetapkan.
- [ ] Rate limiting diterapkan.
- [ ] Form Request validation diterapkan.
- [ ] Policy/Gate diterapkan.
- [ ] File storage bersifat private secara default.
- [ ] Upload MIME dan ukuran file divalidasi.
- [ ] Query menggunakan parameter binding.
- [ ] Sensitive data tidak masuk ke log.
- [ ] Audit log tidak dapat dimodifikasi melalui endpoint biasa.
- [ ] Authorization scope diuji.
- [ ] Race condition pada assignment diuji.

Checklist ini menjadi persyaratan implementasi dan pengujian, bukan klaim bahwa keamanan sudah diterapkan.

# 7. Zero-Budget Readiness

Semua development harus dapat berjalan tanpa layanan berbayar.

Ketentuan:

- Backend dapat dijalankan secara lokal.
- Frontend dapat dijalankan secara lokal.
- MySQL dapat berjalan lokal melalui Docker atau instalasi lokal.
- API dapat diuji menggunakan Postman.
- GitHub Free digunakan untuk version control.
- Tidak membutuhkan domain berbayar.
- Tidak membutuhkan AI API berbayar.
- Tidak membutuhkan layanan cloud berbayar untuk pengembangan.

AWS digunakan secara bertahap untuk pembelajaran dan eksperimen melalui fasilitas bootcamp yang tersedia. Infrastruktur cloud bukan syarat agar aplikasi tetap dapat dikembangkan secara lokal.

Status: APPROVED.

# 8. Final Design Decisions

Keputusan yang dikunci untuk CloudDesk v1:

| Area | Final Decision |
|---|---|
| Architecture | Separate frontend & backend |
| Frontend | Next.js |
| Backend | Laravel |
| Database | MySQL |
| API | REST API v1 |
| Authentication | Sanctum SPA |
| Authorization | RBAC |
| Roles | Multi-role support |
| Ticket assignment | Assignment history |
| Asset assignment | Assignment history |
| SLA | Business calendar based |
| Timestamp | UTC |
| Database engine | InnoDB |
| Tenant model | Single tenant |
| Development cost | Rp0 target |

Perubahan terhadap keputusan ini harus memiliki alasan teknis dan dicatat pada dokumentasi.

# 9. Implementation Readiness Checklist

## Architecture
- [x] Frontend dan backend dipisahkan.
- [x] Technology stack ditetapkan.
- [x] Struktur monorepo ditetapkan.
- [x] Authentication strategy ditetapkan.
- [x] Authorization strategy ditetapkan.

## Database
- [x] ERD dirancang.
- [x] Entity utama ditentukan.
- [x] Relasi utama ditentukan.
- [x] Schema tabel dirancang.
- [x] Migration planning tersedia.
- [x] Historical data rules ditentukan.
- [x] Timestamp ownership ditentukan.

## API
- [x] API versioning ditentukan.
- [x] Response format ditentukan.
- [x] Error format ditentukan.
- [x] Authentication flow ditentukan.
- [x] Endpoint utama didokumentasikan.
- [x] Ticket lifecycle ditentukan.
- [x] Asset lifecycle ditentukan.
- [x] SLA contract ditentukan.
- [x] Pagination dan filtering ditentukan.

## Security
- [x] Security architecture ditentukan.
- [x] Authorization principles ditentukan.
- [x] File upload rules ditentukan.
- [x] Audit logging requirements ditentukan.

## Implementation
- [ ] Laravel project dibuat.
- [ ] Next.js project dibuat.
- [ ] MySQL dikonfigurasi.
- [ ] Docker environment berjalan.
- [ ] Database migrations dibuat.
- [ ] Database seeders dibuat.
- [ ] API endpoint mulai diimplementasikan.
- [ ] Automated tests mulai dibuat.

# 10. Stage 3 Entry Criteria

CloudDesk dapat memasuki Stage 3 — Project Foundation setelah keputusan desain Stage 2 dikunci.

Stage 3 tidak langsung membangun seluruh modul bisnis.

Fokus awal:

1. Membuat monorepo.
2. Membuat Laravel backend.
3. Membuat Next.js frontend.
4. Menghubungkan MySQL.
5. Menyiapkan Docker/local environment.
6. Mengatur environment variables.
7. Menyiapkan Git.
8. Membuat health check API.
9. Menguji komunikasi frontend dan backend.
10. Menyiapkan dokumentasi teknis awal.

Setelah fondasi berhasil diuji, barulah implementasi authentication dan RBAC dimulai.

---

**END OF STAGE 2.4**

**DESIGN STATUS: READY FOR STAGE 3 — PROJECT FOUNDATION**

Catatan: Status ready berarti rancangan siap dijadikan dasar implementasi. Ini bukan berarti aplikasi, database, API, atau kontrol keamanan sudah dibangun dan diuji.