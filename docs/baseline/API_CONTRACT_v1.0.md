# CLOUDDESK
## STAGE 2.3 — API CONTRACT DESIGN

**Dokumen:** API Contract Specification  
**Versi:** 1.0  
**Status:** Design Specification  
**Arsitektur:** Next.js + Laravel REST API + MySQL  
**API Version:** `/api/v1`

---

# 1. Tujuan

Dokumen ini menetapkan standar komunikasi antara frontend Next.js dan backend Laravel pada CloudDesk.

Tujuan utamanya:

1. Menentukan endpoint untuk setiap modul.
2. Menetapkan format request dan response.
3. Menetapkan format error dan validasi.
4. Menentukan autentikasi menggunakan Laravel Sanctum.
5. Menentukan aturan authorization berdasarkan role dan permission.
6. Menetapkan pagination, filtering, sorting, dan pencarian.
7. Menetapkan alur bisnis untuk ticket, asset, SLA, dan modul lainnya.
8. Menjadi dasar dokumentasi OpenAPI dan pengujian Postman.

Laravel merupakan sumber kebenaran untuk seluruh business logic. Frontend tidak boleh menjadi penentu akhir validitas data maupun hak akses.

# 2. Arsitektur Komunikasi

Struktur aplikasi:

```text
clouddesk/
├── frontend/       # Next.js App Router
├── backend/        # Laravel REST API
├── docs/           # Dokumentasi sistem dan API
├── docker/
├── docker-compose.yml
└── README.md
```

Alur komunikasi:

```text
Browser
   |
   v
Next.js Frontend
   |
   | HTTP / JSON
   v
Laravel REST API
   |
   v
Authentication & Authorization
   |
   v
Business Logic / Service Layer
   |
   v
MySQL Database
```

Frontend bertanggung jawab untuk:
- Menampilkan antarmuka.
- Mengelola interaksi pengguna.
- Mengirim request ke backend.
- Menampilkan response dan error.
- Menjaga pengalaman pengguna.

Backend bertanggung jawab untuk:
- Authentication.
- Authorization.
- Validasi request.
- Business logic.
- Database transaction.
- Perhitungan SLA.
- Pengelolaan file.
- Audit logging.
- Pengiriman notifikasi.

# 3. API Standards

## 3.1 Base URL

Development:

```text
http://localhost:8000/api/v1
```

Frontend:

```text
http://localhost:3000
```

Semua endpoint API versi pertama menggunakan prefix:

```text
/api/v1
```

## 3.2 HTTP Methods

| Method | Fungsi |
|---|---|
| GET | Mengambil data |
| POST | Membuat data atau menjalankan action |
| PUT | Mengganti keseluruhan resource |
| PATCH | Memperbarui sebagian resource |
| DELETE | Menghapus resource |

Gunakan HTTP status code secara konsisten.

| Status | Penggunaan |
|---|---|
| 200 | Request berhasil |
| 201 | Resource berhasil dibuat |
| 204 | Berhasil tanpa response body |
| 400 | Request tidak valid |
| 401 | Belum terautentikasi |
| 403 | Tidak memiliki izin |
| 404 | Resource tidak ditemukan |
| 409 | Konflik data atau state |
| 422 | Validasi gagal |
| 429 | Terlalu banyak request |
| 500 | Kesalahan server |

## 3.3 Request Headers

Request JSON:

```http
Accept: application/json
Content-Type: application/json
```

Untuk upload file gunakan:

```http
Accept: application/json
Content-Type: multipart/form-data
```

Request yang membutuhkan autentikasi harus membawa cookie session dan CSRF token sesuai mekanisme Sanctum.

## 3.4 Format Success Response

Semua response sukses yang mengembalikan data menggunakan format:

```json
{
  "success": true,
  "message": "Data retrieved successfully.",
  "data": {}
}
```

Contoh response collection:

```json
{
  "success": true,
  "message": "Tickets retrieved successfully.",
  "data": [],
  "meta": {
    "current_page": 1,
    "per_page": 15,
    "total": 120,
    "last_page": 8
  },
  "links": {
    "first": "...",
    "last": "...",
    "prev": null,
    "next": "..."
  }
}
```

Response `204 No Content` tidak membutuhkan JSON body.

# 4. Error Response Standard

## 4.1 General Error

```json
{
  "success": false,
  "message": "The requested resource could not be processed.",
  "errors": null
}
```

## 4.2 Validation Error

HTTP 422:

```json
{
  "success": false,
  "message": "The given data was invalid.",
  "errors": {
    "title": [
      "The title field is required."
    ],
    "priority_id": [
      "The selected priority is invalid."
    ]
  }
}
```

Frontend harus menampilkan pesan validasi pada field yang sesuai.

## 4.3 Unauthorized

HTTP 401:

```json
{
  "success": false,
  "message": "Unauthenticated.",
  "errors": null
}
```

## 4.4 Forbidden

HTTP 403:

```json
{
  "success": false,
  "message": "You do not have permission to perform this action.",
  "errors": null
}
```

## 4.5 Conflict

HTTP 409 digunakan ketika aksi bertentangan dengan kondisi data saat ini.

Contoh:
- Tiket sudah ditutup.
- Asset sedang dipinjam oleh pengguna lain.
- Tiket tidak dapat di-assign karena statusnya tidak memungkinkan.
- Operasi bertentangan dengan state resource terbaru.

# 5. Authentication — Laravel Sanctum

CloudDesk menggunakan Sanctum SPA Cookie Authentication.

Tidak menggunakan token autentikasi yang disimpan di localStorage.

## 5.1 Authentication Flow

Urutan login:

1. Frontend meminta CSRF cookie.
2. Browser menerima cookie CSRF.
3. Frontend mengirim request login.
4. Laravel memvalidasi kredensial.
5. Laravel membuat session autentikasi.
6. Browser menyimpan session cookie.
7. Frontend meminta informasi pengguna.
8. Pengguna dapat mengakses halaman sesuai permission.

## 5.2 Authentication Endpoints

| Method | Endpoint | Fungsi |
|---|---|---|
| GET | `/sanctum/csrf-cookie` | Meminta CSRF cookie |
| POST | `/api/v1/auth/login` | Login |
| POST | `/api/v1/auth/logout` | Logout |
| GET | `/api/v1/auth/me` | Informasi pengguna aktif |
| POST | `/api/v1/auth/forgot-password` | Meminta reset password |
| POST | `/api/v1/auth/reset-password` | Reset password |
| PUT | `/api/v1/auth/password` | Mengubah password |

## 5.3 Login Request

```json
{
  "email": "admin@clouddesk.local",
  "password": "example-password"
}
```

## 5.4 Login Response

```json
{
  "success": true,
  "message": "Login successful.",
  "data": {
    "user": {
      "id": 1,
      "name": "System Administrator",
      "email": "admin@clouddesk.local",
      "department": null,
      "roles": [
        "super_admin"
      ],
      "permissions": [
        "dashboard.view",
        "tickets.view",
        "tickets.create"
      ]
    }
  }
}
```

Password tidak boleh dikembalikan dalam response.

## 5.5 Current User

`GET /auth/me`

Mengembalikan:
- Identitas pengguna.
- Department.
- Role.
- Permissions.
- Status akun.

Frontend menggunakan response ini untuk membangun navigasi dan tampilan berdasarkan hak akses.

Backend tetap wajib melakukan authorization pada setiap request.

## 5.6 Security Requirements

- Session cookie menggunakan HttpOnly.
- Secure cookie wajib pada HTTPS.
- SameSite dikonfigurasi sesuai deployment.
- CSRF protection wajib aktif.
- CORS hanya mengizinkan origin frontend yang ditentukan.
- Password menggunakan hashing Laravel.
- Login memiliki rate limiting.
- Logout harus mengakhiri session.
- Jangan menyimpan password, session ID, atau token sensitif di log aplikasi.

# 6. Role & Permission

CloudDesk memiliki empat role utama:

| Role | Deskripsi |
|---|---|
| Super Admin | Administrasi dan konfigurasi sistem |
| IT Manager | Pengawasan operasional IT |
| Technician | Penanganan tiket dan aset |
| Employee | Pengguna layanan IT |

Role dan permission menggunakan sistem database RBAC.

Nama permission mengikuti pola:

```text
module.action
```

Contoh:

```text
dashboard.view
tickets.view
tickets.create
tickets.assign
tickets.update
tickets.close
assets.view
assets.create
assets.assign
users.view
users.create
reports.view
audit_logs.view
```

## 6.1 Authorization Principles

- Super Admin memiliki akses administrasi sistem.
- IT Manager mengelola operasional IT sesuai ruang lingkup kewenangannya.
- Technician mengakses pekerjaan yang menjadi tanggung jawabnya dan data operasional yang diizinkan.
- Employee membuat tiket, melihat tiket miliknya, dan mengakses informasi yang tersedia bagi pengguna.
- Akses tidak boleh hanya disembunyikan melalui frontend.
- Semua endpoint harus memeriksa permission dan ownership/scope yang relevan.

Daftar permission final dan pemetaan setiap role akan ditetapkan pada implementasi RBAC. Role tidak boleh dianggap memiliki izin hanya karena nama role-nya.

# 7. Dashboard API

| Method | Endpoint | Permission |
|---|---|---|
| GET | `/dashboard/overview` | `dashboard.view` |
| GET | `/dashboard/ticket-statistics` | `dashboard.view` |
| GET | `/dashboard/ticket-trends` | `dashboard.view` |
| GET | `/dashboard/asset-statistics` | `dashboard.view` |
| GET | `/dashboard/sla-performance` | `dashboard.view` |
| GET | `/dashboard/recent-activities` | `dashboard.view` |

Dashboard response dapat berisi:
- Total tiket.
- Open tickets.
- In-progress tickets.
- Resolved tickets.
- Overdue tickets.
- SLA compliance.
- Asset summary.
- Ticket trend.
- Recent activities.

Data dashboard harus mengikuti akses pengguna. Employee tidak boleh menerima statistik seluruh organisasi jika tidak diizinkan.

# 8. User Management API

| Method | Endpoint | Fungsi |
|---|---|---|
| GET | `/users` | Daftar pengguna |
| POST | `/users` | Membuat pengguna |
| GET | `/users/{id}` | Detail pengguna |
| PUT | `/users/{id}` | Memperbarui pengguna |
| PATCH | `/users/{id}/status` | Mengubah status |
| PUT | `/users/{id}/roles` | Mengatur role |
| PUT | `/users/{id}/department` | Mengatur department |
| DELETE | `/users/{id}` | Soft delete pengguna |

Permission utama:
- `users.view`
- `users.create`
- `users.update`
- `users.delete`
- `users.assign_roles`

Pembuatan dan perubahan role harus divalidasi oleh backend.

# 9. Department Management API

| Method | Endpoint | Fungsi |
|---|---|---|
| GET | `/departments` | Daftar department |
| POST | `/departments` | Membuat department |
| GET | `/departments/{id}` | Detail department |
| PUT | `/departments/{id}` | Memperbarui department |
| DELETE | `/departments/{id}` | Menghapus department |

Department yang masih digunakan oleh pengguna atau memiliki relasi operasional tidak boleh dihapus secara sembarangan.

# 10. Ticket Management API

Ticket merupakan modul utama CloudDesk.

## 10.1 Ticket Endpoints

| Method | Endpoint | Fungsi |
|---|---|---|
| GET | `/tickets` | Daftar tiket |
| POST | `/tickets` | Membuat tiket |
| GET | `/tickets/{id}` | Detail tiket |
| PUT | `/tickets/{id}` | Memperbarui informasi tiket |
| PATCH | `/tickets/{id}/status` | Mengubah status |
| POST | `/tickets/{id}/assign` | Assign technician |
| POST | `/tickets/{id}/unassign` | Melepas assignment |
| POST | `/tickets/{id}/comments` | Menambahkan komentar |
| GET | `/tickets/{id}/comments` | Daftar komentar |
| POST | `/tickets/{id}/attachments` | Upload attachment |
| DELETE | `/tickets/{id}/attachments/{attachmentId}` | Menghapus attachment |
| GET | `/tickets/{id}/history` | Riwayat tiket |
| POST | `/tickets/{id}/resolve` | Menyelesaikan tiket |
| POST | `/tickets/{id}/close` | Menutup tiket |
| POST | `/tickets/{id}/reopen` | Membuka kembali tiket |

## 10.2 Create Ticket Request

```json
{
  "title": "Unable to access company email",
  "description": "The company email cannot be accessed.",
  "category_id": 1,
  "priority_id": 2,
  "asset_id": null
}
```

Backend menetapkan:
- Ticket number.
- Requester berdasarkan pengguna yang login.
- Initial status.
- Created timestamp.
- SLA tracking.
- Audit history.

Requester tidak boleh mengirim user ID lain untuk membuat tiket atas nama orang lain melalui endpoint standar Employee.

## 10.3 Ticket Response

```json
{
  "success": true,
  "message": "Ticket created successfully.",
  "data": {
    "id": 101,
    "ticket_number": "CD-2026-000101",
    "title": "Unable to access company email",
    "status": {
      "code": "open",
      "name": "Open"
    },
    "priority": {
      "code": "medium",
      "name": "Medium"
    },
    "requester": {
      "id": 15,
      "name": "John Doe"
    },
    "assignee": null,
    "created_at": "2026-12-15T09:00:00Z"
  }
}
```

## 10.4 Ticket Assignment Request

`POST /tickets/{id}/assign`

```json
{
  "technician_id": 8,
  "notes": "Assigned to handle email access issue."
}
```

Backend wajib:
- Memastikan pengguna yang dituju merupakan technician yang aktif dan memenuhi aturan assignment.
- Memeriksa status tiket.
- Mengunci data yang diperlukan saat transaksi.
- Memperbarui `tickets.assignee_id`.
- Membuat record `ticket_assignments`.
- Membuat ticket history.
- Membuat audit log.

Perubahan current assignee dan assignment history harus dilakukan dalam satu database transaction.

## 10.5 Ticket Comment Request

`POST /tickets/{id}/comments`

```json
{
  "body": "Please restart the email application.",
  "visibility": "public"
}
```

Nilai visibility:
- `public`: dapat dilihat requester sesuai hak akses.
- `internal`: hanya pengguna internal yang memiliki izin.

Backend wajib memastikan pengguna memiliki izin membuat komentar dengan visibility tersebut.

## 10.6 Ticket Lifecycle

Alur status dasar:

```text
Open
  |
  v
In Progress
  |
  v
Pending (optional)
  |
  v
In Progress
  |
  v
Resolved
  |
  v
Closed
```

Reopen dapat dilakukan jika aturan bisnis mengizinkan.

Aturan:
- Status hanya dapat berubah melalui transisi yang valid.
- Employee tidak boleh mengubah tiket ke status operasional internal secara langsung.
- Resolved dan Closed merupakan aksi yang berbeda.
- Setiap perubahan status tercatat di ticket history.
- Perubahan penting dicatat di audit log.
- SLA pause tidak otomatis aktif hanya karena status Pending. Harus mengikuti aturan pause yang eksplisit.

Gunakan endpoint action khusus untuk resolve, close, dan reopen agar aturan bisnis dapat divalidasi secara konsisten.

# 11. Ticket Categories & Priorities

| Method | Endpoint | Fungsi |
|---|---|---|
| GET | `/ticket-categories` | Daftar kategori |
| POST | `/ticket-categories` | Membuat kategori |
| PUT | `/ticket-categories/{id}` | Memperbarui kategori |
| DELETE | `/ticket-categories/{id}` | Menghapus kategori |
| GET | `/ticket-priorities` | Daftar prioritas |

Priority dan category yang sudah digunakan oleh tiket historis sebaiknya dinonaktifkan, bukan dihapus secara permanen.

# 12. Asset Management API

| Method | Endpoint | Fungsi |
|---|---|---|
| GET | `/assets` | Daftar asset |
| POST | `/assets` | Membuat asset |
| GET | `/assets/{id}` | Detail asset |
| PUT | `/assets/{id}` | Memperbarui asset |
| PATCH | `/assets/{id}/status` | Mengubah status |
| POST | `/assets/{id}/assign` | Assign asset |
| POST | `/assets/{id}/return` | Mengembalikan asset |
| GET | `/assets/{id}/assignments` | Riwayat assignment |
| GET | `/assets/{id}/maintenance` | Riwayat maintenance |
| POST | `/assets/{id}/maintenance` | Membuat maintenance record |
| PUT | `/assets/{id}/maintenance/{maintenanceId}` | Memperbarui maintenance |

## 12.1 Asset Assignment

`POST /assets/{id}/assign`

```json
{
  "user_id": 15,
  "assigned_at": "2026-12-15T09:00:00Z",
  "notes": "Assigned for daily work."
}
```

Backend wajib:
- Memastikan asset dapat di-assign.
- Memastikan belum ada assignment aktif.
- Memvalidasi pengguna tujuan.
- Menjalankan database transaction dan row locking.
- Membuat assignment record.

Asset hanya boleh memiliki satu assignment aktif dalam satu waktu.

## 12.2 Asset Return

`POST /assets/{id}/return`

```json
{
  "returned_at": "2026-12-20T09:00:00Z",
  "condition": "good",
  "notes": "Asset returned in good condition."
}
```

Tanggal dan kondisi pengembalian divalidasi backend. Assignment aktif ditutup dengan mengisi `returned_at`.

# 13. SLA Management API

SLA menggunakan business calendar yang dapat dikonfigurasi.

## 13.1 SLA Endpoints

| Method | Endpoint | Fungsi |
|---|---|---|
| GET | `/sla/policies` | Daftar SLA policy |
| POST | `/sla/policies` | Membuat SLA policy |
| GET | `/sla/policies/{id}` | Detail policy |
| PUT | `/sla/policies/{id}` | Memperbarui policy |
| GET | `/sla/tracking` | Daftar SLA tracking |
| GET | `/sla/tracking/{ticketId}` | SLA tiket |
| POST | `/tickets/{id}/sla/pause` | Pause SLA |
| POST | `/tickets/{id}/sla/resume` | Resume SLA |
| GET | `/business-calendars` | Daftar kalender |
| POST | `/business-calendars` | Membuat kalender |
| PUT | `/business-calendars/{id}` | Memperbarui kalender |

## 13.2 SLA Tracking Response

```json
{
  "success": true,
  "message": "SLA tracking retrieved successfully.",
  "data": {
    "ticket_id": 101,
    "policy_id": 1,
    "first_response_due_at": "2026-12-15T10:00:00Z",
    "resolution_due_at": "2026-12-16T09:00:00Z",
    "first_response_breached_at": null,
    "resolution_breached_at": null,
    "paused_seconds": 0,
    "status": "on_track"
  }
}
```

## 13.3 SLA Business Rules

- Target SLA ditentukan berdasarkan kebijakan aktif dan prioritas tiket.
- Versi pertama menggunakan satu default policy yang dapat dikonfigurasi berdasarkan priority.
- Policy yang diterapkan disimpan pada `sla_tracking.sla_policy_id`.
- Deadline dihitung berdasarkan business calendar.
- Hari libur dan exception kalender harus diperhitungkan.
- Pause dan resume harus mencatat alasan serta waktu.
- Perhitungan durasi menggunakan business time, bukan sekadar selisih waktu kalender.
- First response mengacu pada respons yang memenuhi definisi first response.
- Penyelesaian tiket menggunakan `tickets.resolved_at` sebagai timestamp utama.
- Pelanggaran SLA dicatat dan tidak boleh hilang hanya karena tiket kemudian diselesaikan.

SLA tracking tidak menyimpan salinan mutable `first_response_at` dan `resolved_at` yang sudah tersedia di tabel tickets. Hal ini menghindari dua sumber data yang berbeda untuk satu peristiwa.

# 14. Knowledge Base API

| Method | Endpoint | Fungsi |
|---|---|---|
| GET | `/knowledge/articles` | Daftar artikel |
| POST | `/knowledge/articles` | Membuat artikel |
| GET | `/knowledge/articles/{id}` | Detail artikel |
| PUT | `/knowledge/articles/{id}` | Memperbarui artikel |
| DELETE | `/knowledge/articles/{id}` | Menghapus artikel |
| PATCH | `/knowledge/articles/{id}/publish` | Publish artikel |
| PATCH | `/knowledge/articles/{id}/archive` | Archive artikel |
| GET | `/knowledge/categories` | Daftar kategori |

Artikel dapat memiliki status:
- Draft
- Published
- Archived

Artikel draft hanya dapat dilihat oleh pengguna yang memiliki izin.

# 15. Notification API

| Method | Endpoint | Fungsi |
|---|---|---|
| GET | `/notifications` | Daftar notifikasi |
| GET | `/notifications/unread-count` | Jumlah belum dibaca |
| PATCH | `/notifications/{id}/read` | Tandai dibaca |
| PATCH | `/notifications/read-all` | Tandai semua dibaca |
| DELETE | `/notifications/{id}` | Hapus notifikasi |

Pengguna hanya dapat mengakses notifikasi miliknya sendiri kecuali terdapat izin administratif khusus.

Notifikasi dapat dihasilkan oleh:
- Ticket created.
- Ticket assigned.
- Ticket status changed.
- New comment.
- SLA warning.
- SLA breached.
- Asset assigned.
- Asset returned.

Untuk versi pertama, penyimpanan notifikasi menggunakan database. Pengiriman real-time dapat ditambahkan kemudian tanpa mengubah kontrak dasar endpoint.

# 16. Reports & Analytics API

| Method | Endpoint | Fungsi |
|---|---|---|
| GET | `/reports/tickets` | Laporan tiket |
| GET | `/reports/sla` | Laporan SLA |
| GET | `/reports/assets` | Laporan asset |
| GET | `/reports/technicians` | Kinerja technician |
| GET | `/reports/departments` | Statistik department |
| GET | `/reports/export` | Export laporan |

Filter umum:
- `date_from`
- `date_to`
- `department_id`
- `priority_id`
- `status`
- `technician_id`

Format export yang didukung akan ditetapkan pada implementasi. Export harus tetap mengikuti permission dan scope data pengguna.

# 17. Audit Log API

| Method | Endpoint | Fungsi |
|---|---|---|
| GET | `/audit-logs` | Daftar audit log |
| GET | `/audit-logs/{id}` | Detail audit log |

Audit log mencatat aktivitas penting:
- Login dan logout.
- Perubahan role dan permission.
- Perubahan user.
- Ticket assignment.
- Ticket status change.
- Asset assignment.
- Perubahan SLA policy.
- Perubahan konfigurasi sistem.

Audit log bersifat append-only pada level aplikasi.

Tidak boleh menyimpan password, session ID, access token, atau data rahasia dalam payload audit.

# 18. System Configuration API

| Method | Endpoint | Fungsi |
|---|---|---|
| GET | `/settings` | Daftar konfigurasi |
| GET | `/settings/{key}` | Detail konfigurasi |
| PUT | `/settings/{key}` | Memperbarui konfigurasi |

Konfigurasi sensitif tidak boleh dikembalikan kepada pengguna yang tidak memiliki izin.

Secret aplikasi, database credential, dan environment variable tidak boleh dikelola sebagai konfigurasi biasa melalui API ini.

# 19. Pagination, Filtering, Sorting & Search

## 19.1 Pagination

Contoh:

```http
GET /api/v1/tickets?page=1&per_page=15
```

Default:
- `page = 1`
- `per_page = 15`
- Maksimum `per_page = 100`

Backend harus membatasi nilai pagination.

## 19.2 Filtering

Contoh:

```http
GET /api/v1/tickets?status=open&priority_id=2
```

Filter harus menggunakan field yang diizinkan oleh endpoint.

## 19.3 Sorting

Contoh:

```http
GET /api/v1/tickets?sort_by=created_at&sort_direction=desc
```

Backend harus menggunakan whitelist field yang boleh di-sort. Jangan memasukkan input sorting langsung ke SQL.

## 19.4 Search

Contoh:

```http
GET /api/v1/tickets?search=email
```

Pencarian hanya dilakukan pada kolom yang ditetapkan untuk endpoint tersebut.

## 19.5 Combined Query

```http
GET /api/v1/tickets?page=1&per_page=15&status=open&priority_id=2&sort_by=created_at&sort_direction=desc&search=email
```

# 20. File Upload Contract

Endpoint upload ticket attachment:

```http
POST /api/v1/tickets/{id}/attachments
```

Request menggunakan multipart/form-data.

Field:

```text
file: binary
```

Aturan:
- Maksimum ukuran file ditetapkan melalui konfigurasi.
- MIME type dan ekstensi harus divalidasi.
- Nama file disimpan menggunakan nama yang aman dan unik.
- Jangan mempercayai nama file dari pengguna.
- File disimpan di private storage secara default.
- Download harus melalui endpoint yang melakukan authorization.
- File tidak boleh diakses hanya dengan menebak URL storage.

Download endpoint:

```http
GET /api/v1/tickets/{id}/attachments/{attachmentId}/download
```

File upload dan download harus memeriksa hak akses pengguna terhadap tiket.

# 21. API Security

Standar keamanan:

1. Authentication menggunakan Sanctum.
2. Authorization menggunakan permission dan scope akses.
3. Validasi seluruh input di backend.
4. Gunakan Form Request untuk validasi request.
5. Gunakan database transaction untuk operasi multi-tabel.
6. Gunakan row locking untuk operasi yang berisiko race condition.
7. Terapkan rate limiting untuk endpoint sensitif.
8. Batasi CORS pada origin yang diizinkan.
9. Terapkan CSRF protection.
10. Gunakan parameter binding untuk query database.
11. Jangan mengembalikan informasi internal saat terjadi error.
12. Terapkan pembatasan akses terhadap file.
13. Audit aktivitas penting.
14. Jangan mengandalkan validasi frontend sebagai perlindungan backend.

# 22. API Documentation — OpenAPI

Dokumentasi API menggunakan OpenAPI 3.x.

File yang direncanakan:

```text
docs/
├── api/
│   ├── openapi.yaml
│   ├── authentication.md
│   ├── authorization.md
│   ├── error-responses.md
│   ├── ticket-lifecycle.md
│   └── sla-rules.md
```

OpenAPI harus mendokumentasikan:
- Endpoint.
- HTTP method.
- Request parameters.
- Request body.
- Response schema.
- HTTP status codes.
- Authentication requirements.
- Permission requirements.
- Error response.

Dokumentasi harus diperbarui saat kontrak API berubah.

# 23. Postman Testing

Collection yang direncanakan:

```text
CloudDesk API
├── Authentication
├── Dashboard
├── Users
├── Departments
├── Tickets
├── Ticket Comments
├── Ticket Attachments
├── Assets
├── SLA
├── Knowledge Base
├── Notifications
├── Reports
├── Audit Logs
└── Settings
```

Environment:

```text
base_url = http://localhost:8000/api/v1
frontend_url = http://localhost:3000
```

Test wajib mencakup:
- Successful request.
- Validation error.
- Unauthenticated request.
- Forbidden request.
- Not found.
- Conflict.
- Pagination.
- Filtering.
- Authorization scope.
- Ticket lifecycle.
- Assignment concurrency.
- Asset assignment concurrency.
- SLA pause and resume.

# 24. Implementation Rules

Aturan implementasi:

1. Semua endpoint berada di bawah `/api/v1`.
2. Laravel menjadi satu-satunya sumber business logic.
3. Frontend tidak boleh mengubah data langsung ke database.
4. Gunakan response format yang konsisten.
5. Gunakan Form Request untuk validasi.
6. Gunakan Policy/Gate atau mekanisme authorization yang konsisten.
7. Gunakan Service Layer untuk business logic yang kompleks.
8. Gunakan database transaction pada operasi multi-tabel.
9. Gunakan API Resource untuk transformasi response.
10. Gunakan test untuk menguji permission dan business rules.
11. Jangan membuat endpoint yang hanya mengembalikan data dummy untuk menyamarkan fitur yang belum dibuat.
12. Jangan menandai fitur sebagai selesai sebelum endpoint dan alur bisnisnya benar-benar berfungsi.

# 25. Acceptance Criteria

Tahap API Contract Design dianggap selesai apabila:

- [ ] Base URL dan versioning ditetapkan.
- [ ] Format request dan response ditetapkan.
- [ ] Format error ditetapkan.
- [ ] Authentication flow ditetapkan.
- [ ] Role dan permission strategy ditetapkan.
- [ ] Endpoint seluruh modul utama terdaftar.
- [ ] Ticket lifecycle ditetapkan.
- [ ] Asset assignment rules ditetapkan.
- [ ] SLA contract ditetapkan.
- [ ] Pagination, filtering, sorting, dan search ditetapkan.
- [ ] File upload contract ditetapkan.
- [ ] Security requirements ditetapkan.
- [ ] OpenAPI structure ditetapkan.
- [ ] Postman testing strategy ditetapkan.
- [ ] Tidak ada duplikasi sumber data utama untuk timestamp lifecycle tiket.

---

## END OF STAGE 2.3
**CloudDesk — API Contract Design v1.0**