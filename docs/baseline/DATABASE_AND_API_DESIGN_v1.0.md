# CLOUDDESK — DATABASE & API DESIGN
**Version:** 1.0  
**Phase:** 2 — Technical Design  
**Status:** Design Baseline

## 1. DATABASE ARCHITECTURE

Database: MySQL  
Primary Key: BIGINT UNSIGNED  
Foreign Key: InnoDB  
Character Set: utf8mb4  
Naming Convention: snake_case  
Timestamp: created_at, updated_at

Prinsip:
- Gunakan foreign key untuk menjaga integritas relasi.
- Gunakan index pada kolom pencarian dan foreign key.
- Gunakan transaksi database untuk proses yang melibatkan banyak perubahan.
- Gunakan soft delete hanya untuk data yang memang membutuhkan pemulihan.
- Jangan menghapus riwayat transaksi dan audit secara sembarangan.
- Simpan waktu secara konsisten dalam UTC; tampilkan sesuai zona waktu pengguna.

## 2. ENTITY & TABLE DESIGN

### A. Identity & Access Management

**users**
- id
- name
- email (unique)
- password
- department_id (nullable)
- is_active
- email_verified_at
- last_login_at
- created_at
- updated_at
- deleted_at

**roles**
- id
- name (unique)
- display_name
- description
- created_at
- updated_at

**permissions**
- id
- name (unique)
- module
- description
- created_at
- updated_at

**role_user**
- id
- user_id
- role_id
- created_at

**permission_role**
- id
- permission_id
- role_id
- created_at

Satu user dapat memiliki lebih dari satu role. Permission diberikan melalui role.

### B. Organization

**departments**
- id
- name
- code (unique)
- description
- manager_id (nullable)
- is_active
- created_at
- updated_at

### C. Ticket Management

**ticket_categories**
- id
- name
- description
- is_active
- created_at
- updated_at

**ticket_priorities**
- id
- name
- level
- response_target_minutes
- resolution_target_minutes
- is_active
- created_at
- updated_at

**ticket_statuses**
- id
- name
- code (unique)
- is_final
- created_at
- updated_at

**tickets**
- id
- ticket_number (unique)
- requester_id
- assignee_id (nullable)
- department_id
- category_id
- priority_id
- status_id
- asset_id (nullable)
- subject
- description
- resolution_summary (nullable)
- resolved_at (nullable)
- closed_at (nullable)
- created_at
- updated_at
- deleted_at

**ticket_comments**
- id
- ticket_id
- user_id
- comment
- visibility (public/internal)
- created_at
- updated_at

**ticket_attachments**
- id
- ticket_id
- comment_id (nullable)
- uploaded_by
- original_name
- storage_path
- mime_type
- file_size
- created_at

**ticket_histories**
- id
- ticket_id
- actor_id
- action
- old_value (JSON, nullable)
- new_value (JSON, nullable)
- description
- created_at

### D. Asset Management

**asset_categories**
- id
- name
- description
- created_at
- updated_at

**assets**
- id
- asset_code (unique)
- category_id
- brand
- model
- serial_number (nullable)
- purchase_date (nullable)
- warranty_expiration (nullable)
- condition
- status
- location
- description
- created_at
- updated_at
- deleted_at

**asset_assignments**
- id
- asset_id
- user_id
- assigned_by
- assigned_at
- returned_at (nullable)
- notes
- created_at
- updated_at

**asset_maintenance**
- id
- asset_id
- reported_by
- performed_by (nullable)
- maintenance_type
- description
- cost (nullable)
- started_at
- completed_at (nullable)
- created_at
- updated_at

### E. SLA Management

**sla_policies**
- id
- name
- description
- is_active
- created_at
- updated_at

**sla_policy_priorities**
- id
- sla_policy_id
- priority_id
- response_target_minutes
- resolution_target_minutes
- created_at
- updated_at

**sla_tracking**
- id
- ticket_id (unique)
- sla_policy_id
- response_due_at
- resolution_due_at
- first_response_at (nullable)
- resolved_at (nullable)
- response_breached_at (nullable)
- resolution_breached_at (nullable)
- paused_minutes
- created_at
- updated_at

### F. Knowledge Base

**knowledge_categories**
- id
- name
- description
- created_at
- updated_at

**knowledge_articles**
- id
- category_id
- author_id
- title
- slug (unique)
- content
- status (draft/published/archived)
- published_at (nullable)
- created_at
- updated_at

### G. Notifications & Audit

**notifications**
- id
- user_id
- type
- title
- message
- data (JSON, nullable)
- read_at (nullable)
- created_at
- updated_at

**audit_logs**
- id
- actor_id (nullable)
- action
- entity_type
- entity_id
- old_values (JSON, nullable)
- new_values (JSON, nullable)
- ip_address (nullable)
- user_agent (nullable)
- created_at

### H. System Configuration

**system_settings**
- id
- key (unique)
- value (JSON or text)
- description
- updated_by
- created_at
- updated_at

## 3. DATABASE RELATIONSHIPS

- Department has many Users.
- User belongs to Department.
- User belongs to many Roles.
- Role belongs to many Permissions.
- Department has many Tickets.
- User can create many Tickets.
- User can be assigned many Tickets.
- Ticket belongs to Category, Priority, and Status.
- Ticket has many Comments, Attachments, and Histories.
- Ticket may reference an Asset.
- Asset belongs to Asset Category.
- Asset has many Assignments and Maintenance Records.
- SLA Policy has many Priority Configurations.
- Ticket has one SLA Tracking record.
- Knowledge Category has many Articles.
- User has many Notifications.
- User may generate many Audit Logs.

## 4. DATABASE CONSTRAINTS & INDEXES

Unique constraints:
- users.email
- roles.name
- permissions.name
- departments.code
- tickets.ticket_number
- assets.asset_code
- knowledge_articles.slug
- system_settings.key

Recommended indexes:
- tickets(requester_id, created_at)
- tickets(assignee_id, status_id)
- tickets(priority_id, status_id)
- tickets(department_id, created_at)
- tickets(category_id)
- ticket_histories(ticket_id, created_at)
- ticket_comments(ticket_id, created_at)
- assets(category_id, status)
- asset_assignments(asset_id, returned_at)
- notifications(user_id, read_at)
- audit_logs(entity_type, entity_id)
- audit_logs(actor_id, created_at)

Foreign keys must use deliberate deletion rules. Historical records should not disappear when a user or asset is deactivated.

## 5. PERMISSION MATRIX

| Module | Super Admin | IT Manager | Technician | Employee |
|---|---|---|---|---|
| Dashboard | Full | Full | Own workload | Own summary |
| Users | Full | View | No access | Own profile |
| Departments | Full | View | View | View |
| Tickets | Full | Full | Assigned | Own tickets |
| Assignment | Full | Full | No | No |
| SLA | Full | Manage | View | No |
| Assets | Full | Manage | View | Assigned assets |
| Knowledge Base | Full | Manage | View | View |
| Reports | Full | Full | Own performance | No |
| Audit Logs | Full | Restricted | No | No |
| Settings | Full | Limited | No | No |

Final authorization must be enforced in Laravel policies and middleware, not merely by hiding frontend menus.

## 6. API CONVENTIONS

Base URL:

/api/v1

Response success:

{
  "success": true,
  "message": "Request completed successfully",
  "data": {}
}

Response error:

{
  "success": false,
  "message": "Validation failed",
  "errors": {}
}

Pagination:

{
  "data": [],
  "meta": {
    "current_page": 1,
    "per_page": 15,
    "total": 0,
    "last_page": 1
  }
}

Use standard HTTP status codes:
- 200: Success
- 201: Created
- 204: No Content
- 401: Unauthenticated
- 403: Forbidden
- 404: Not Found
- 409: Conflict
- 422: Validation Error
- 429: Too Many Requests
- 500: Server Error

## 7. API ENDPOINT CATALOG

### Authentication
- POST /auth/login
- POST /auth/logout
- GET /auth/me
- POST /auth/forgot-password
- POST /auth/reset-password

### Dashboard
- GET /dashboard/summary
- GET /dashboard/ticket-statistics
- GET /dashboard/sla-statistics
- GET /dashboard/technician-performance

### Users
- GET /users
- POST /users
- GET /users/{id}
- PUT /users/{id}
- DELETE /users/{id}
- PATCH /users/{id}/status
- PUT /users/{id}/roles

### Departments
- GET /departments
- POST /departments
- GET /departments/{id}
- PUT /departments/{id}
- DELETE /departments/{id}

### Tickets
- GET /tickets
- POST /tickets
- GET /tickets/{id}
- PUT /tickets/{id}
- POST /tickets/{id}/assign
- POST /tickets/{id}/status
- POST /tickets/{id}/comments
- POST /tickets/{id}/attachments
- POST /tickets/{id}/resolve
- POST /tickets/{id}/close
- POST /tickets/{id}/reopen
- GET /tickets/{id}/history

### Assets
- GET /assets
- POST /assets
- GET /assets/{id}
- PUT /assets/{id}
- DELETE /assets/{id}
- POST /assets/{id}/assign
- POST /assets/{id}/return
- GET /assets/{id}/history
- GET /assets/{id}/maintenance
- POST /assets/{id}/maintenance

### SLA
- GET /sla/policies
- POST /sla/policies
- GET /sla/policies/{id}
- PUT /sla/policies/{id}
- DELETE /sla/policies/{id}
- GET /sla/monitoring
- GET /sla/breaches

### Knowledge Base
- GET /knowledge/articles
- POST /knowledge/articles
- GET /knowledge/articles/{id}
- PUT /knowledge/articles/{id}
- DELETE /knowledge/articles/{id}
- POST /knowledge/articles/{id}/publish

### Reports
- GET /reports/tickets
- GET /reports/sla
- GET /reports/assets
- GET /reports/technicians
- GET /reports/departments

### Notifications
- GET /notifications
- PATCH /notifications/{id}/read
- PATCH /notifications/read-all

### Audit
- GET /audit-logs
- GET /audit-logs/{id}

## 8. AUTHENTICATION STRATEGY

Gunakan Laravel Sanctum dengan pendekatan SPA cookie authentication jika frontend dan backend berada pada domain yang memenuhi persyaratan konfigurasi Sanctum.

Persyaratan:
- HTTPS pada production.
- Secure cookie.
- HttpOnly cookie.
- SameSite sesuai deployment.
- CSRF protection.
- CORS allowlist.
- Session expiration.
- Backend authorization.

Untuk development, frontend dan backend perlu dikonfigurasi agar mekanisme cookie dan CSRF berjalan konsisten.

## 9. BUSINESS RULES

### Ticket
- Employee hanya dapat mengakses tiket yang menjadi haknya.
- Technician hanya dapat menangani tiket yang ditugaskan kepadanya, kecuali diberi permission tambahan.
- Assignment harus mencatat pelaku dan waktu.
- Setiap perubahan status harus dicatat.
- Tiket Resolved dan Closed mengikuti aturan transisi.
- Ticket number harus unik.

### Asset
- Satu aset tidak boleh memiliki lebih dari satu assignment aktif.
- Aset dalam status Maintenance tidak dapat diberikan kepada karyawan.
- Setiap perpindahan aset wajib dicatat.
- Aset yang sudah memiliki riwayat tidak boleh dihapus secara fisik tanpa kebijakan khusus.

### SLA
- SLA dimulai ketika tiket dibuat atau diterima sesuai kebijakan.
- First response harus dibedakan dari komentar internal.
- Perhitungan waktu kerja harus memperhatikan business calendar.
- Perubahan prioritas harus mempunyai aturan recalculation.
- SLA breach tidak boleh dihapus hanya karena tiket ditutup.

### Audit
- Aktivitas sensitif wajib dicatat.
- Pengguna biasa tidak boleh menghapus audit log.
- Informasi rahasia seperti password dan token tidak boleh masuk audit payload.

## 10. IMPLEMENTATION GATE

Sebelum coding dimulai, pastikan:
- [ ] ERD sudah disepakati.
- [ ] Seluruh foreign key sudah ditentukan.
- [ ] Permission matrix sudah disepakati.
- [ ] API contract sudah disepakati.
- [ ] Authentication flow sudah dirancang.
- [ ] Ticket lifecycle sudah ditentukan.
- [ ] SLA business rules sudah ditentukan.
- [ ] File upload strategy sudah ditentukan.
- [ ] Testing requirements sudah ditentukan.

**Dokumen ini adalah rancangan awal teknis. Detail implementasi harus mengikuti kebutuhan dan hasil validasi setiap modul.**