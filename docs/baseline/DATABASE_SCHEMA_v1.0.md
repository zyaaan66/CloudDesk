# CLOUDDESK — DETAILED DATABASE SCHEMA
**Version:** 1.0  
**Phase:** 2.2 — Database Specification  
**Database:** MySQL 8+  
**Framework:** Laravel  
**Status:** Technical Design

---

# A. IDENTITY & ORGANIZATION

## 1. departments

| Column | Type | Nullable | Constraint |
|---|---|---|---|
| id | BIGINT UNSIGNED | No | PK |
| name | VARCHAR(150) | No | |
| code | VARCHAR(30) | No | UNIQUE |
| description | TEXT | Yes | |
| manager_id | BIGINT UNSIGNED | Yes | FK users.id |
| is_active | BOOLEAN | No | DEFAULT TRUE |
| created_at | TIMESTAMP | Yes | |
| updated_at | TIMESTAMP | Yes | |

Index: manager_id, is_active.

Catatan: manager_id ditambahkan setelah tabel users dibuat untuk menghindari circular migration dependency.

## 2. users

| Column | Type | Nullable | Constraint |
|---|---|---|---|
| id | BIGINT UNSIGNED | No | PK |
| name | VARCHAR(150) | No | |
| email | VARCHAR(191) | No | UNIQUE |
| email_verified_at | TIMESTAMP | Yes | |
| password | VARCHAR(255) | No | |
| department_id | BIGINT UNSIGNED | Yes | FK departments.id |
| is_active | BOOLEAN | No | DEFAULT TRUE |
| last_login_at | DATETIME | Yes | |
| remember_token | VARCHAR(100) | Yes | |
| created_at | TIMESTAMP | Yes | |
| updated_at | TIMESTAMP | Yes | |
| deleted_at | TIMESTAMP | Yes | Soft delete |

Index: department_id, is_active.

Password harus disimpan menggunakan password hashing Laravel.

## 3. roles

| Column | Type | Nullable | Constraint |
|---|---|---|---|
| id | BIGINT UNSIGNED | No | PK |
| name | VARCHAR(100) | No | UNIQUE |
| display_name | VARCHAR(150) | No | |
| description | TEXT | Yes | |
| created_at | TIMESTAMP | Yes | |
| updated_at | TIMESTAMP | Yes | |

Seed awal:
- super_admin
- it_manager
- technician
- employee

## 4. permissions

| Column | Type | Nullable | Constraint |
|---|---|---|---|
| id | BIGINT UNSIGNED | No | PK |
| name | VARCHAR(150) | No | UNIQUE |
| module | VARCHAR(100) | No | |
| description | TEXT | Yes | |
| created_at | TIMESTAMP | Yes | |
| updated_at | TIMESTAMP | Yes | |

Contoh permission:
- tickets.view
- tickets.create
- tickets.update
- tickets.assign
- tickets.resolve
- assets.view
- assets.create
- assets.update
- users.manage
- reports.view
- audit_logs.view

## 5. role_user

| Column | Type | Nullable | Constraint |
|---|---|---|---|
| id | BIGINT UNSIGNED | No | PK |
| user_id | BIGINT UNSIGNED | No | FK users.id |
| role_id | BIGINT UNSIGNED | No | FK roles.id |
| created_at | TIMESTAMP | Yes | |

Unique: user_id + role_id.

## 6. permission_role

| Column | Type | Nullable | Constraint |
|---|---|---|---|
| id | BIGINT UNSIGNED | No | PK |
| role_id | BIGINT UNSIGNED | No | FK roles.id |
| permission_id | BIGINT UNSIGNED | No | FK permissions.id |
| created_at | TIMESTAMP | Yes | |

Unique: role_id + permission_id.

---

# B. TICKET MANAGEMENT

## 7. ticket_categories

| Column | Type | Nullable | Constraint |
|---|---|---|---|
| id | BIGINT UNSIGNED | No | PK |
| name | VARCHAR(120) | No | |
| description | TEXT | Yes | |
| is_active | BOOLEAN | No | DEFAULT TRUE |
| created_at | TIMESTAMP | Yes | |
| updated_at | TIMESTAMP | Yes | |

Index: is_active.

## 8. ticket_priorities

| Column | Type | Nullable | Constraint |
|---|---|---|---|
| id | BIGINT UNSIGNED | No | PK |
| name | VARCHAR(50) | No | UNIQUE |
| level | TINYINT UNSIGNED | No | UNIQUE |
| is_active | BOOLEAN | No | DEFAULT TRUE |
| created_at | TIMESTAMP | Yes | |
| updated_at | TIMESTAMP | Yes | |

Seed awal: Critical, High, Medium, Low.

Target SLA tidak disimpan di tabel ini karena target dapat berbeda berdasarkan SLA policy.

## 9. ticket_statuses

| Column | Type | Nullable | Constraint |
|---|---|---|---|
| id | BIGINT UNSIGNED | No | PK |
| code | VARCHAR(50) | No | UNIQUE |
| name | VARCHAR(100) | No | |
| description | TEXT | Yes | |
| is_final | BOOLEAN | No | DEFAULT FALSE |
| is_active | BOOLEAN | No | DEFAULT TRUE |
| sort_order | SMALLINT UNSIGNED | No | DEFAULT 0 |
| created_at | TIMESTAMP | Yes | |
| updated_at | TIMESTAMP | Yes | |

Seed awal:
- OPEN
- ASSIGNED
- IN_PROGRESS
- PENDING
- RESOLVED
- CLOSED
- CANCELLED

## 10. tickets

| Column | Type | Nullable | Constraint |
|---|---|---|---|
| id | BIGINT UNSIGNED | No | PK |
| ticket_number | VARCHAR(40) | No | UNIQUE |
| requester_id | BIGINT UNSIGNED | No | FK users.id |
| assignee_id | BIGINT UNSIGNED | Yes | FK users.id |
| department_id | BIGINT UNSIGNED | No | FK departments.id |
| category_id | BIGINT UNSIGNED | No | FK ticket_categories.id |
| priority_id | BIGINT UNSIGNED | No | FK ticket_priorities.id |
| status_id | BIGINT UNSIGNED | No | FK ticket_statuses.id |
| asset_id | BIGINT UNSIGNED | Yes | FK assets.id |
| subject | VARCHAR(200) | No | |
| description | TEXT | No | |
| resolution_summary | TEXT | Yes | |
| first_response_at | DATETIME | Yes | |
| resolved_at | DATETIME | Yes | |
| closed_at | DATETIME | Yes | |
| created_at | TIMESTAMP | Yes | |
| updated_at | TIMESTAMP | Yes | |
| deleted_at | TIMESTAMP | Yes | Soft delete |

Indexes:
- requester_id + created_at
- assignee_id + status_id
- department_id + created_at
- priority_id + status_id
- category_id
- status_id + created_at

Ticket number dibuat oleh backend dengan mekanisme yang aman terhadap benturan nomor.

## 11. ticket_comments

| Column | Type | Nullable | Constraint |
|---|---|---|---|
| id | BIGINT UNSIGNED | No | PK |
| ticket_id | BIGINT UNSIGNED | No | FK tickets.id |
| user_id | BIGINT UNSIGNED | No | FK users.id |
| comment | TEXT | No | |
| visibility | VARCHAR(20) | No | DEFAULT public |
| created_at | TIMESTAMP | Yes | |
| updated_at | TIMESTAMP | Yes | |

Nilai visibility yang diperbolehkan:
- public
- internal

Index: ticket_id + created_at.

Komentar internal hanya dapat dilihat pengguna dengan permission yang sesuai.

## 12. ticket_attachments

| Column | Type | Nullable | Constraint |
|---|---|---|---|
| id | BIGINT UNSIGNED | No | PK |
| ticket_id | BIGINT UNSIGNED | No | FK tickets.id |
| comment_id | BIGINT UNSIGNED | Yes | FK ticket_comments.id |
| uploaded_by | BIGINT UNSIGNED | No | FK users.id |
| original_name | VARCHAR(255) | No | |
| storage_path | VARCHAR(500) | No | |
| mime_type | VARCHAR(150) | No | |
| file_size | BIGINT UNSIGNED | No | |
| created_at | TIMESTAMP | Yes | |

Index: ticket_id, uploaded_by.

File disimpan pada storage, bukan sebagai binary database.

## 13. ticket_histories

| Column | Type | Nullable | Constraint |
|---|---|---|---|
| id | BIGINT UNSIGNED | No | PK |
| ticket_id | BIGINT UNSIGNED | No | FK tickets.id |
| actor_id | BIGINT UNSIGNED | Yes | FK users.id |
| action | VARCHAR(100) | No | |
| old_value | JSON | Yes | |
| new_value | JSON | Yes | |
| description | TEXT | Yes | |
| created_at | TIMESTAMP | Yes | |

Index: ticket_id + created_at.

History merupakan catatan perubahan operasional dan tidak boleh dihapus secara sembarangan.

## 14. ticket_assignments

| Column | Type | Nullable | Constraint |
|---|---|---|---|
| id | BIGINT UNSIGNED | No | PK |
| ticket_id | BIGINT UNSIGNED | No | FK tickets.id |
| assigned_to | BIGINT UNSIGNED | No | FK users.id |
| assigned_by | BIGINT UNSIGNED | No | FK users.id |
| assigned_at | DATETIME | No | |
| unassigned_at | DATETIME | Yes | |
| notes | TEXT | Yes | |
| created_at | TIMESTAMP | Yes | |
| updated_at | TIMESTAMP | Yes | |

Index:
- ticket_id + assigned_at
- assigned_to + unassigned_at

Assignment aktif ditentukan oleh unassigned_at IS NULL.

Backend harus memastikan assignee_id pada tickets konsisten dengan assignment aktif.

---

# C. ASSET MANAGEMENT

## 15. asset_categories

| Column | Type | Nullable | Constraint |
|---|---|---|---|
| id | BIGINT UNSIGNED | No | PK |
| name | VARCHAR(120) | No | UNIQUE |
| description | TEXT | Yes | |
| created_at | TIMESTAMP | Yes | |
| updated_at | TIMESTAMP | Yes | |

## 16. assets

| Column | Type | Nullable | Constraint |
|---|---|---|---|
| id | BIGINT UNSIGNED | No | PK |
| asset_code | VARCHAR(50) | No | UNIQUE |
| category_id | BIGINT UNSIGNED | No | FK asset_categories.id |
| brand | VARCHAR(100) | Yes | |
| model | VARCHAR(150) | Yes | |
| serial_number | VARCHAR(150) | Yes | UNIQUE |
| purchase_date | DATE | Yes | |
| warranty_expiration | DATE | Yes | |
| condition | VARCHAR(30) | No | |
| status | VARCHAR(30) | No | |
| location | VARCHAR(200) | Yes | |
| description | TEXT | Yes | |
| created_at | TIMESTAMP | Yes | |
| updated_at | TIMESTAMP | Yes | |
| deleted_at | TIMESTAMP | Yes | Soft delete |

Indexes:
- category_id + status
- status
- serial_number

Nilai condition:
- excellent
- good
- fair
- poor

Nilai status:
- available
- assigned
- maintenance
- damaged
- retired

## 17. asset_assignments

| Column | Type | Nullable | Constraint |
|---|---|---|---|
| id | BIGINT UNSIGNED | No | PK |
| asset_id | BIGINT UNSIGNED | No | FK assets.id |
| user_id | BIGINT UNSIGNED | No | FK users.id |
| assigned_by | BIGINT UNSIGNED | No | FK users.id |
| assigned_at | DATETIME | No | |
| returned_at | DATETIME | Yes | |
| notes | TEXT | Yes | |
| created_at | TIMESTAMP | Yes | |
| updated_at | TIMESTAMP | Yes | |

Indexes:
- asset_id + returned_at
- user_id + assigned_at

Maksimal satu assignment aktif per aset. Implementasi harus menggunakan transaksi dan strategi locking yang sesuai.

## 18. asset_maintenance

| Column | Type | Nullable | Constraint |
|---|---|---|---|
| id | BIGINT UNSIGNED | No | PK |
| asset_id | BIGINT UNSIGNED | No | FK assets.id |
| reported_by | BIGINT UNSIGNED | No | FK users.id |
| performed_by | BIGINT UNSIGNED | Yes | FK users.id |
| maintenance_type | VARCHAR(50) | No | |
| description | TEXT | No | |
| cost | DECIMAL(12,2) | Yes | |
| started_at | DATETIME | No | |
| completed_at | DATETIME | Yes | |
| created_at | TIMESTAMP | Yes | |
| updated_at | TIMESTAMP | Yes | |

Index: asset_id + started_at.

---

# D. SLA & BUSINESS CALENDAR

## 19. business_calendars

| Column | Type | Nullable | Constraint |
|---|---|---|---|
| id | BIGINT UNSIGNED | No | PK |
| name | VARCHAR(150) | No | |
| timezone | VARCHAR(100) | No | |
| is_active | BOOLEAN | No | DEFAULT TRUE |
| created_at | TIMESTAMP | Yes | |
| updated_at | TIMESTAMP | Yes | |

Contoh timezone: Asia/Jakarta.

## 20. business_calendar_days

| Column | Type | Nullable | Constraint |
|---|---|---|---|
| id | BIGINT UNSIGNED | No | PK |
| business_calendar_id | BIGINT UNSIGNED | No | FK business_calendars.id |
| day_of_week | TINYINT UNSIGNED | No | |
| start_time | TIME | Yes | |
| end_time | TIME | Yes | |
| is_working_day | BOOLEAN | No | DEFAULT FALSE |
| created_at | TIMESTAMP | Yes | |
| updated_at | TIMESTAMP | Yes | |

Unique: business_calendar_id + day_of_week.

Konvensi day_of_week harus konsisten, misalnya 1 = Monday sampai 7 = Sunday.

## 21. business_calendar_exceptions

| Column | Type | Nullable | Constraint |
|---|---|---|---|
| id | BIGINT UNSIGNED | No | PK |
| business_calendar_id | BIGINT UNSIGNED | No | FK business_calendars.id |
| exception_date | DATE | No | |
| name | VARCHAR(150) | No | |
| is_working_day | BOOLEAN | No | DEFAULT FALSE |
| start_time | TIME | Yes | |
| end_time | TIME | Yes | |
| created_at | TIMESTAMP | Yes | |
| updated_at | TIMESTAMP | Yes | |

Unique: business_calendar_id + exception_date.

Mendukung hari libur, cuti bersama, dan hari kerja khusus.

## 22. sla_policies

| Column | Type | Nullable | Constraint |
|---|---|---|---|
| id | BIGINT UNSIGNED | No | PK |
| business_calendar_id | BIGINT UNSIGNED | No | FK business_calendars.id |
| name | VARCHAR(150) | No | |
| description | TEXT | Yes | |
| is_active | BOOLEAN | No | DEFAULT TRUE |
| created_at | TIMESTAMP | Yes | |
| updated_at | TIMESTAMP | Yes | |

## 23. sla_policy_priorities

| Column | Type | Nullable | Constraint |
|---|---|---|---|
| id | BIGINT UNSIGNED | No | PK |
| sla_policy_id | BIGINT UNSIGNED | No | FK sla_policies.id |
| priority_id | BIGINT UNSIGNED | No | FK ticket_priorities.id |
| response_target_minutes | INT UNSIGNED | No | |
| resolution_target_minutes | INT UNSIGNED | No | |
| created_at | TIMESTAMP | Yes | |
| updated_at | TIMESTAMP | Yes | |

Unique: sla_policy_id + priority_id.

## 24. sla_tracking

| Column | Type | Nullable | Constraint |
|---|---|---|---|
| id | BIGINT UNSIGNED | No | PK |
| ticket_id | BIGINT UNSIGNED | No | FK tickets.id, UNIQUE |
| sla_policy_id | BIGINT UNSIGNED | No | FK sla_policies.id |
| response_due_at | DATETIME | No | |
| resolution_due_at | DATETIME | No | |
| first_response_at | DATETIME | Yes | |
| resolved_at | DATETIME | Yes | |
| response_breached_at | DATETIME | Yes | |
| resolution_breached_at | DATETIME | Yes | |
| created_at | TIMESTAMP | Yes | |
| updated_at | TIMESTAMP | Yes | |

## 25. sla_pauses

| Column | Type | Nullable | Constraint |
|---|---|---|---|
| id | BIGINT UNSIGNED | No | PK |
| sla_tracking_id | BIGINT UNSIGNED | No | FK sla_tracking.id |
| started_at | DATETIME | No | |
| ended_at | DATETIME | Yes | |
| reason | VARCHAR(255) | No | |
| created_at | TIMESTAMP | Yes | |
| updated_at | TIMESTAMP | Yes | |

Index: sla_tracking_id + started_at.

Aturan pause harus ditentukan berdasarkan status dan kebijakan SLA. Jangan menghentikan SLA secara otomatis untuk semua status Pending tanpa memeriksa alasan dan kebijakan.

---

# E. KNOWLEDGE BASE

## 26. knowledge_categories

| Column | Type | Nullable | Constraint |
|---|---|---|---|
| id | BIGINT UNSIGNED | No | PK |
| name | VARCHAR(120) | No | UNIQUE |
| description | TEXT | Yes | |
| created_at | TIMESTAMP | Yes | |
| updated_at | TIMESTAMP | Yes | |

## 27. knowledge_articles

| Column | Type | Nullable | Constraint |
|---|---|---|---|
| id | BIGINT UNSIGNED | No | PK |
| category_id | BIGINT UNSIGNED | No | FK knowledge_categories.id |
| author_id | BIGINT UNSIGNED | No | FK users.id |
| title | VARCHAR(200) | No | |
| slug | VARCHAR(220) | No | UNIQUE |
| content | LONGTEXT | No | |
| status | VARCHAR(30) | No | DEFAULT draft |
| published_at | DATETIME | Yes | |
| created_at | TIMESTAMP | Yes | |
| updated_at | TIMESTAMP | Yes | |

Status:
- draft
- published
- archived

---

# F. NOTIFICATIONS, AUDIT & SETTINGS

## 28. notifications

| Column | Type | Nullable | Constraint |
|---|---|---|---|
| id | BIGINT UNSIGNED | No | PK |
| user_id | BIGINT UNSIGNED | No | FK users.id |
| type | VARCHAR(100) | No | |
| title | VARCHAR(200) | No | |
| message | TEXT | No | |
| data | JSON | Yes | |
| read_at | DATETIME | Yes | |
| created_at | TIMESTAMP | Yes | |
| updated_at | TIMESTAMP | Yes | |

Index: user_id + read_at + created_at.

## 29. audit_logs

| Column | Type | Nullable | Constraint |
|---|---|---|---|
| id | BIGINT UNSIGNED | No | PK |
| actor_id | BIGINT UNSIGNED | Yes | FK users.id |
| action | VARCHAR(120) | No | |
| entity_type | VARCHAR(120) | No | |
| entity_id | BIGINT UNSIGNED | Yes | |
| old_values | JSON | Yes | |
| new_values | JSON | Yes | |
| ip_address | VARCHAR(45) | Yes | |
| user_agent | VARCHAR(500) | Yes | |
| created_at | TIMESTAMP | Yes | |

Indexes:
- actor_id + created_at
- entity_type + entity_id
- action + created_at

Audit log bersifat append-only pada level aplikasi. Perubahan atau penghapusan harus dibatasi dan diawasi.

## 30. system_settings

| Column | Type | Nullable | Constraint |
|---|---|---|---|
| id | BIGINT UNSIGNED | No | PK |
| key | VARCHAR(150) | No | UNIQUE |
| value | JSON | Yes | |
| description | TEXT | Yes | |
| updated_by | BIGINT UNSIGNED | Yes | FK users.id |
| created_at | TIMESTAMP | Yes | |
| updated_at | TIMESTAMP | Yes | |

Jangan menyimpan password, API secret, token, atau credential dalam tabel konfigurasi biasa.

---

# 3. GLOBAL DATABASE RULES

## Primary & Foreign Keys
- Seluruh ID menggunakan BIGINT UNSIGNED.
- Foreign key harus memiliki tipe yang sama dengan primary key tujuan.
- Gunakan InnoDB.
- Gunakan RESTRICT atau kebijakan penghapusan yang disengaja untuk data historis.
- Jangan menghapus user yang masih memiliki relasi bisnis penting.

## Timestamps
- Simpan waktu operasional dalam UTC.
- Business calendar memiliki timezone sendiri.
- Gunakan konversi timezone saat menampilkan waktu kepada pengguna.
- Gunakan DATETIME untuk waktu SLA yang dihitung oleh aplikasi secara konsisten.

## Monetary Values
- Gunakan DECIMAL(12,2).
- Jangan menggunakan FLOAT atau DOUBLE untuk nilai uang.

## JSON
Gunakan JSON hanya untuk data fleksibel seperti:
- Audit old_values dan new_values.
- Notification data.
- System settings.

Data yang memerlukan relasi, filter, atau pencarian rutin tetap harus menggunakan kolom terstruktur.

## Soft Delete
Gunakan soft delete secara selektif:
- Users
- Tickets
- Assets

Jangan otomatis menerapkan soft delete ke tabel transaksi historis seperti ticket_histories dan audit_logs.

---

# 4. MIGRATION EXECUTION ORDER

Urutan migration wajib memperhatikan foreign key dependency.

| Order | Migration Group |
|---|---|
| 01 | Create departments |
| 02 | Create users |
| 03 | Add departments.manager_id |
| 04 | Create roles |
| 05 | Create permissions |
| 06 | Create role_user |
| 07 | Create permission_role |
| 08 | Create ticket_categories |
| 09 | Create ticket_priorities |
| 10 | Create ticket_statuses |
| 11 | Create asset_categories |
| 12 | Create assets |
| 13 | Create tickets |
| 14 | Create ticket_comments |
| 15 | Create ticket_attachments |
| 16 | Create ticket_histories |
| 17 | Create ticket_assignments |
| 18 | Create asset_assignments |
| 19 | Create asset_maintenance |
| 20 | Create business_calendars |
| 21 | Create business_calendar_days |
| 22 | Create business_calendar_exceptions |
| 23 | Create sla_policies |
| 24 | Create sla_policy_priorities |
| 25 | Create sla_tracking |
| 26 | Create sla_pauses |
| 27 | Create knowledge_categories |
| 28 | Create knowledge_articles |
| 29 | Create notifications |
| 30 | Create audit_logs |
| 31 | Create system_settings |

Urutan tersebut merupakan urutan dependensi. Nama file migration nantinya menggunakan timestamp Laravel dan dapat memiliki beberapa migration dalam satu grup.

---

# 5. SEEDER PLAN

Seeder awal:

1. RoleSeeder
2. PermissionSeeder
3. RolePermissionSeeder
4. TicketPrioritySeeder
5. TicketStatusSeeder
6. TicketCategorySeeder
7. AssetCategorySeeder
8. BusinessCalendarSeeder
9. SlaPolicySeeder
10. AdminUserSeeder

Seeder harus idempotent: menjalankan seeder berulang kali tidak membuat data master duplikat.

Akun administrator awal harus dikonfigurasi dengan aman. Jangan menaruh password produksi dalam source code atau repository.

---

# 6. DATABASE ACCEPTANCE CHECKLIST

- [ ] Seluruh 30 tabel sudah dispesifikasikan.
- [ ] Semua primary key dan foreign key konsisten.
- [ ] Semua unique constraints sudah ditentukan.
- [ ] Semua index penting sudah ditentukan.
- [ ] Circular dependency departments/users sudah diatasi.
- [ ] Ticket assignment history sudah disediakan.
- [ ] Asset assignment history sudah disediakan.
- [ ] SLA business calendar sudah disediakan.
- [ ] SLA pause history sudah disediakan.
- [ ] Audit log sudah disediakan.
- [ ] Migration dependency order sudah ditentukan.
- [ ] Seeder plan sudah ditentukan.
- [ ] Penghapusan data historis sudah dibatasi.

**END OF DATABASE SPECIFICATION v1.0**