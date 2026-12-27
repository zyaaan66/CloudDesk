> **Catatan:** dokumen ini adalah baseline v1.0. Bagian yang bertentangan digantikan oleh `docs/architecture/DESIGN-DECISIONS.md`.

# CLOUDDESK
## Enterprise IT Service Management Platform
**System Blueprint — Version 1.0**

**Project Type:** Full-Stack Web Application  
**Scope:** Enterprise-oriented  
**UI Direction:** Premium Enterprise  
**Architecture:** Frontend–Backend Separation  
**Budget Target:** Rp0  
**Status:** Planning & System Analysis

---

# 1. Product Overview

## 1.1 Product Definition

CloudDesk adalah platform IT Service Management (ITSM) berbasis web yang dirancang untuk membantu perusahaan mengelola layanan teknologi informasi secara terpusat.

Sistem ini mengintegrasikan pelaporan gangguan, manajemen tiket, inventaris aset IT, pengelolaan teknisi, SLA, knowledge base, monitoring operasional, dan pelaporan kinerja.

CloudDesk dirancang menggunakan pendekatan modular agar setiap bagian sistem memiliki tanggung jawab yang jelas dan dapat dikembangkan secara independen.

## 1.2 Business Problems

CloudDesk ditujukan untuk menyelesaikan permasalahan berikut:

| Permasalahan | Solusi CloudDesk |
|---|---|
| Laporan gangguan tersebar | Centralized Ticket Management |
| Penanganan tiket tidak terpantau | Assignment & Workflow Tracking |
| Tidak ada target penyelesaian | SLA Management |
| Inventaris tidak terdokumentasi | IT Asset Management |
| Sulit mengukur performa teknisi | Performance Analytics |
| Solusi masalah berulang tidak terdokumentasi | Knowledge Base |
| Perubahan data sulit dilacak | Audit Trail |
| Manajemen tidak memiliki laporan terpadu | Reporting & Analytics |

## 1.3 Product Objectives

1. Menyatukan operasional layanan IT dalam satu platform.
2. Meningkatkan transparansi proses penanganan gangguan.
3. Mengontrol inventaris perangkat perusahaan.
4. Mengukur performa tim IT melalui indikator terukur.
5. Menyediakan riwayat aktivitas dan perubahan data.
6. Mendukung pengambilan keputusan melalui laporan operasional.

---

# 2. Target Users & Organizational Structure

CloudDesk menggunakan empat role utama.

## 2.1 Super Admin

Bertanggung jawab terhadap konfigurasi dan administrasi sistem.

Hak akses:
- Mengelola pengguna.
- Mengelola role dan permission.
- Mengelola departemen.
- Mengelola kategori tiket.
- Mengatur konfigurasi sistem.
- Mengakses seluruh laporan.
- Mengakses audit log.
- Mengelola konfigurasi SLA.

## 2.2 IT Manager

Bertanggung jawab terhadap pengawasan operasional IT.

Hak akses:
- Melihat seluruh tiket.
- Mengelola assignment teknisi.
- Memantau SLA.
- Melihat performa teknisi.
- Mengakses laporan.
- Mengelola knowledge base.
- Memantau inventaris aset.
- Melakukan eskalasi tiket.

## 2.3 Technician

Bertanggung jawab terhadap penanganan masalah IT.

Hak akses:
- Melihat tiket yang ditugaskan.
- Memperbarui status tiket.
- Menambahkan catatan penanganan.
- Mengunggah bukti pekerjaan.
- Mengakses informasi aset.
- Mengakses knowledge base.
- Melihat performa pribadi.

## 2.4 Employee

Merupakan pengguna layanan IT perusahaan.

Hak akses:
- Membuat tiket.
- Melihat tiket milik sendiri.
- Menambahkan komentar.
- Mengunggah lampiran.
- Memantau status tiket.
- Melihat informasi aset yang ditugaskan kepadanya.
- Mengakses knowledge base.

**Prinsip keamanan:** role menentukan kelompok akses, sedangkan permission menentukan tindakan spesifik yang boleh dilakukan.

---

# 3. Functional Modules

CloudDesk memiliki modul berikut.

## 3.1 Dashboard & Analytics

Fungsi:
- Ringkasan jumlah tiket.
- Tiket terbuka.
- Tiket dalam proses.
- Tiket selesai.
- Tiket melewati SLA.
- Grafik tren tiket.
- Distribusi kategori masalah.
- Performa teknisi.
- Ringkasan kondisi aset.

Dashboard harus menampilkan data sesuai role pengguna.

## 3.2 Ticket Management

Modul inti untuk mengelola siklus penanganan gangguan IT.

Fitur:
- Create ticket.
- Ticket categorization.
- Priority management.
- Assignment management.
- Ticket status tracking.
- Internal notes.
- Public comments.
- Attachment upload.
- Ticket history.
- Reopen ticket.
- Escalation.
- Resolution documentation.

Status tiket yang direncanakan:

- Open
- Assigned
- In Progress
- Pending
- Resolved
- Closed
- Cancelled

Setiap perubahan status harus mengikuti aturan transisi yang ditentukan backend.

## 3.3 IT Asset Management

Mengelola inventaris perangkat perusahaan.

Kategori:
- Laptop.
- Desktop.
- Monitor.
- Printer.
- Network equipment.
- Server.
- Peripheral.

Fitur:
- Asset registration.
- Asset code.
- Serial number.
- Asset category.
- Brand and model.
- Purchase date.
- Warranty expiration.
- Asset condition.
- Assignment to employee.
- Asset location.
- Maintenance history.
- Asset status.
- Asset movement history.

Status aset:
- Available
- Assigned
- Maintenance
- Damaged
- Retired

## 3.4 User & Access Management

Fitur:
- User registration by administrator.
- User profile.
- Role assignment.
- Permission management.
- Account activation.
- Account suspension.
- Department assignment.
- Password management.

Sistem tidak memberikan akses administratif secara otomatis kepada pengguna baru.

## 3.5 Technician Management

Fitur:
- Technician directory.
- Technician availability.
- Ticket workload.
- Assignment history.
- Resolution performance.
- Average resolution time.
- Technician activity.

## 3.6 Department Management

Fitur:
- Department creation.
- Department editing.
- Department head assignment.
- Employee mapping.
- Department-level reporting.

## 3.7 SLA Management

SLA (Service Level Agreement) digunakan untuk menetapkan target respons dan penyelesaian tiket.

Contoh rancangan awal:

| Priority | Response Target | Resolution Target |
|---|---:|---:|
| Critical | 15 menit | 4 jam |
| High | 30 menit | 8 jam |
| Medium | 2 jam | 24 jam |
| Low | 4 jam | 48 jam |

Angka tersebut merupakan contoh konfigurasi awal, bukan standar universal.

Fitur:
- SLA policy.
- Priority-based targets.
- Response tracking.
- Resolution tracking.
- SLA breach detection.
- Escalation rules.
- SLA reporting.

Catatan: perhitungan SLA perlu mempertimbangkan kalender kerja, hari libur, dan waktu operasional perusahaan.

## 3.8 Knowledge Base

Pusat dokumentasi solusi permasalahan IT.

Fitur:
- Article creation.
- Article categories.
- Search.
- Tags.
- Draft and published status.
- Article revision.
- Related tickets.
- Author information.

## 3.9 Reports & Analytics

Laporan:
- Ticket summary.
- Ticket resolution report.
- SLA compliance.
- Technician performance.
- Asset inventory.
- Asset maintenance.
- Department performance.
- Ticket category distribution.

Fitur tambahan:
- Filter berdasarkan tanggal.
- Filter berdasarkan departemen.
- Filter berdasarkan teknisi.
- Export CSV.
- Printable reports.

## 3.10 Notifications

Notifikasi untuk:
- Tiket baru.
- Assignment tiket.
- Perubahan status.
- Komentar baru.
- SLA mendekati batas.
- SLA terlewati.
- Tiket selesai.
- Perubahan assignment aset.

Versi awal menggunakan in-app notification. Email notification menjadi pengembangan opsional setelah tersedia layanan gratis yang sesuai.

## 3.11 Audit Log

Mencatat aktivitas penting pengguna.

Contoh:
- User login.
- User creation.
- Role changes.
- Ticket assignment.
- Ticket status changes.
- Asset updates.
- SLA configuration changes.
- Permission changes.

Audit log harus mencatat aktor, tindakan, objek terkait, waktu, dan informasi perubahan yang relevan.

Pengguna biasa tidak boleh mengubah atau menghapus audit log.

---

# 4. Business Workflows

## 4.1 Ticket Lifecycle

1. Employee membuat tiket.
2. Sistem memvalidasi informasi.
3. Tiket dibuat dengan status Open.
4. IT Manager atau mekanisme assignment menetapkan teknisi.
5. Status berubah menjadi Assigned.
6. Teknisi memulai penanganan.
7. Status berubah menjadi In Progress.
8. Teknisi mencatat proses dan solusi.
9. Teknisi mengubah status menjadi Resolved.
10. Employee dapat mengonfirmasi penyelesaian.
11. Tiket ditutup sesuai kebijakan sistem.

Jika masalah belum terselesaikan, tiket dapat dibuka kembali berdasarkan aturan yang berlaku.

## 4.2 Asset Lifecycle

1. Administrator mendaftarkan perangkat.
2. Sistem membuat identitas aset.
3. Aset tersedia untuk digunakan.
4. Aset diberikan kepada karyawan.
5. Sistem mencatat riwayat penugasan.
6. Aset dapat masuk maintenance.
7. Aset dikembalikan atau dipindahkan.
8. Aset dapat dinonaktifkan atau dipensiunkan.

## 4.3 SLA Lifecycle

1. Tiket dibuat.
2. Sistem menentukan SLA berdasarkan prioritas.
3. Sistem mencatat waktu mulai.
4. Sistem memantau target respons dan penyelesaian.
5. Sistem mengirim peringatan ketika mendekati batas.
6. Sistem mencatat pelanggaran jika target terlewati.
7. Data masuk ke laporan SLA.

---

# 5. Technical Architecture

## 5.1 Technology Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js App Router |
| Programming Language | TypeScript |
| UI Framework | React |
| Styling | Tailwind CSS |
| Backend | Laravel |
| Backend Language | PHP |
| API Architecture | REST API |
| Database | MySQL |
| Authentication | Laravel Sanctum |
| API Documentation | OpenAPI |
| API Testing | Postman |
| Version Control | Git & GitHub |
| Containerization | Docker |
| Development Environment | Local |

Versi framework akan dipilih berdasarkan versi stabil dan kompatibilitas saat implementasi dimulai.

## 5.2 Application Architecture

```text
                 USER
                   |
                   v
        NEXT.JS FRONTEND
        - Dashboard
        - Ticket UI
        - Asset UI
        - Reports
        - User Interface
                   |
                   v
             REST API
          HTTP / JSON
                   |
                   v
          LARAVEL BACKEND
          - Controllers
          - Form Requests
          - Services
          - Policies
          - Middleware
          - Events
          - Jobs
                   |
                   v
              MYSQL
          - Users
          - Tickets
          - Assets
          - SLA
          - Reports
          - Audit Logs
```

Frontend dan backend berada dalam satu repository, tetapi memiliki aplikasi dan dependency masing-masing.

## 5.3 Repository Structure

```text
clouddesk/
│
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── app/
│   │   ├── components/
│   │   ├── features/
│   │   ├── hooks/
│   │   ├── lib/
│   │   ├── services/
│   │   ├── types/
│   │   └── styles/
│   ├── package.json
│   └── tsconfig.json
│
├── backend/
│   ├── app/
│   │   ├── Http/
│   │   ├── Models/
│   │   ├── Services/
│   │   ├── Policies/
│   │   ├── Events/
│   │   └── Jobs/
│   ├── database/
│   ├── routes/
│   ├── tests/
│   └── composer.json
│
├── docs/
│   ├── SYSTEM_BLUEPRINT.md
│   ├── DATABASE_DESIGN.md
│   ├── API_DOCUMENTATION.md
│   ├── SECURITY.md
│   └── DEVELOPMENT_GUIDE.md
│
├── docker/
│
├── docker-compose.yml
│
└── README.md
```

Struktur tersebut adalah target organisasi kode. Detail folder dapat disesuaikan dengan konvensi resmi framework ketika implementasi dimulai.

---

# 6. Database Design — Initial Entities

Entitas utama yang direncanakan:

| Entity | Tanggung Jawab |
|---|---|
| users | Data pengguna |
| roles | Role pengguna |
| permissions | Hak akses |
| departments | Departemen |
| tickets | Data tiket |
| ticket_categories | Kategori tiket |
| ticket_comments | Komentar tiket |
| ticket_attachments | Lampiran |
| ticket_histories | Riwayat perubahan |
| assets | Data inventaris |
| asset_categories | Kategori aset |
| asset_assignments | Riwayat penugasan |
| asset_maintenance | Riwayat perawatan |
| sla_policies | Kebijakan SLA |
| sla_tracking | Pelacakan SLA |
| knowledge_articles | Artikel dokumentasi |
| knowledge_categories | Kategori artikel |
| notifications | Notifikasi |
| audit_logs | Riwayat aktivitas |
| system_settings | Konfigurasi sistem |

Relasi detail, foreign keys, indexes, unique constraints, soft deletes, dan aturan retensi akan ditentukan pada Tahap 2.

---

# 7. API Design Principles

API menggunakan prefix:

`/api/v1`

Contoh endpoint:

| Method | Endpoint | Fungsi |
|---|---|---|
| GET | /api/v1/tickets | Daftar tiket |
| POST | /api/v1/tickets | Membuat tiket |
| GET | /api/v1/tickets/{id} | Detail tiket |
| PUT | /api/v1/tickets/{id} | Memperbarui tiket |
| POST | /api/v1/tickets/{id}/assign | Assignment |
| POST | /api/v1/tickets/{id}/comments | Menambahkan komentar |
| POST | /api/v1/tickets/{id}/resolve | Menyelesaikan tiket |
| GET | /api/v1/assets | Daftar aset |
| POST | /api/v1/assets | Mendaftarkan aset |
| GET | /api/v1/users | Daftar pengguna |
| GET | /api/v1/reports/tickets | Laporan tiket |

Prinsip API:
- Consistent response format.
- Input validation.
- Authentication.
- Authorization.
- Pagination.
- Filtering.
- Sorting.
- Rate limiting.
- Error handling.
- API versioning.
- Request logging.

API tidak boleh mempercayai validasi frontend. Seluruh validasi penting wajib dilakukan di backend.

---

# 8. Security Requirements

Keamanan menjadi persyaratan utama.

## Authentication
- Secure authentication.
- Password hashing.
- Session/token management.
- Logout.
- Password reset.
- Login throttling.

## Authorization
- Role-based access control.
- Permission-based authorization.
- Resource ownership checks.
- Backend policy enforcement.

## Data Security
- Validasi seluruh input.
- SQL injection prevention melalui query parameterization dan ORM.
- XSS prevention.
- CSRF protection.
- Secure file upload validation.
- Pembatasan akses lampiran.
- Environment secrets tidak boleh masuk repository.

## Audit & Monitoring
- Audit log.
- Application error logging.
- Login activity.
- Failed authentication tracking.
- Monitoring aktivitas sensitif.

**Ketentuan penting:** jangan menyimpan access token sensitif di localStorage. Mekanisme autentikasi akan dirancang menggunakan cookie yang aman dan konfigurasi CSRF yang sesuai dengan arsitektur deployment.

---

# 9. Premium Enterprise UI/UX Direction

## 9.1 Visual Identity

Arah visual:
- Premium enterprise SaaS.
- Modern corporate.
- Clean information hierarchy.
- Minimalist but functional.
- Data-focused interface.
- Consistent spacing.
- Refined typography.
- Subtle interaction.

Palet awal:

| Element | Color |
|---|---|
| Primary | #0B2968 |
| Primary Dark | #071C49 |
| Background | #F5F7FB |
| Surface | #FFFFFF |
| Text Primary | #172033 |
| Text Secondary | #667085 |
| Border | #E4E9F0 |
| Success | #16A36A |
| Warning | #E7A23B |
| Danger | #DC4C4C |

Warna dapat disempurnakan melalui proses visual design.

## 9.2 Main Layout

Struktur dashboard:

- Sidebar navigation.
- Top navigation bar.
- Breadcrumb.
- Page title.
- Page actions.
- Main content.
- Notification panel.
- User profile menu.

## 9.3 UI Components

Komponen reusable:
- Button.
- Input.
- Select.
- Date picker.
- Data table.
- Status badge.
- Metric card.
- Modal.
- Drawer.
- Dropdown.
- Tabs.
- Pagination.
- Search.
- Filter panel.
- Empty state.
- Loading skeleton.
- Toast notification.
- Confirmation dialog.

## 9.4 Interaction & Motion

- Smooth transitions.
- Subtle hover feedback.
- Sidebar interaction.
- Table filtering.
- Modal and drawer animations.
- Loading skeleton.
- Responsive navigation.
- Accessible keyboard interactions.

Animasi tidak boleh mengganggu produktivitas pengguna.

## 9.5 Responsive Design

Target:
- Desktop: pengalaman operasional utama.
- Tablet: layout adaptif.
- Mobile: akses tiket, notifikasi, dan informasi penting.

---

# 10. Non-Functional Requirements

| Area | Requirement |
|---|---|
| Performance | Pagination dan query optimization |
| Security | Authentication dan authorization di backend |
| Reliability | Validasi transaksi dan error handling |
| Maintainability | Modular architecture |
| Scalability | Pemisahan frontend dan backend |
| Usability | UI konsisten dan mudah digunakan |
| Accessibility | Keyboard navigation dan kontras memadai |
| Observability | Logging dan audit trail |
| Testing | Unit, feature, integration, dan E2E testing |
| Documentation | API dan technical documentation |

---

# 11. Testing Strategy

## Backend
- Unit testing untuk business logic.
- Feature testing untuk endpoint.
- Authorization testing.
- Validation testing.
- Database relationship testing.
- SLA calculation testing.

## Frontend
- Component testing.
- Form validation testing.
- State management testing.
- API integration testing.
- Responsive testing.

## End-to-End
- Employee membuat tiket.
- Manager melakukan assignment.
- Technician menyelesaikan tiket.
- Employee mengonfirmasi penyelesaian.
- Manager melihat laporan.
- Admin mengelola aset.
- Pengguna tanpa izin mencoba mengakses fitur terlarang.

Semua alur penting harus diuji sebelum dianggap selesai.

---

# 12. Development Roadmap

| Phase | Fokus | Output |
|---|---|---|
| 1 | System Blueprint | Dokumen perencanaan |
| 2 | Database & API Design | ERD dan API specification |
| 3 | Project Foundation | Repository dan konfigurasi |
| 4 | Authentication & RBAC | Login dan kontrol akses |
| 5 | User & Department | Manajemen organisasi |
| 6 | Ticket Management | Sistem tiket |
| 7 | SLA & Notifications | Monitoring dan notifikasi |
| 8 | Asset Management | Inventaris aset |
| 9 | Knowledge Base | Dokumentasi solusi |
| 10 | Reports & Analytics | Laporan operasional |
| 11 | Audit & Security | Audit trail dan hardening |
| 12 | Testing & Refinement | Sistem teruji |
| 13 | AWS & Deployment | Infrastruktur dan deployment |

Setiap phase memiliki kriteria penerimaan, pengujian, dokumentasi, dan handover.

---

# 13. Zero-Budget Infrastructure Strategy

Target biaya pengembangan: **Rp0**.

## Local Development
- Next.js berjalan secara lokal.
- Laravel berjalan secara lokal.
- MySQL menggunakan Docker atau instalasi lokal.
- Git dan GitHub Free.
- Postman untuk pengujian API.

## Deployment
- Frontend: pertimbangkan Vercel Hobby.
- Backend: cari layanan hosting yang menyediakan free tier sesuai kebutuhan.
- Database: MySQL lokal selama development; hosting gratis dipilih setelah memverifikasi ketersediaannya.
- Domain: gunakan subdomain gratis.
- AWS: gunakan sandbox bootcamp jika disediakan.

**Aturan biaya:** tidak membuat resource AWS berbayar, tidak mengandalkan kredit promosi sebagai layanan gratis permanen, dan tidak memasukkan layanan berbayar ke arsitektur wajib.

Deployment online baru dilakukan setelah batas gratis dan persyaratan akun diverifikasi.

---

# 14. Project Acceptance Criteria

CloudDesk dapat dinyatakan mencapai target versi pertama apabila:

1. Pengguna dapat login dan logout dengan aman.
2. Sistem dapat menerapkan role dan permission.
3. Employee dapat membuat dan memantau tiket.
4. Manager dapat mengatur assignment.
5. Technician dapat menangani dan menyelesaikan tiket.
6. SLA dapat dihitung dan dipantau.
7. Sistem dapat mengelola aset perusahaan.
8. Sistem menyimpan riwayat perubahan penting.
9. Knowledge base dapat digunakan.
10. Laporan operasional dapat dihasilkan.
11. API memiliki dokumentasi.
12. Seluruh alur utama telah diuji.
13. UI responsif dan konsisten.
14. Repository memiliki README dan dokumentasi teknis.
15. Sistem dapat dijalankan secara lokal tanpa layanan berbayar.

---

# 15. Project Development Principles

Ketentuan yang berlaku selama pengembangan:

1. Tidak mengembangkan fitur secara asal tanpa analisis kebutuhan.
2. Tidak membuat UI yang hanya berupa mockup tanpa fungsi.
3. Tidak menaruh business logic utama di frontend.
4. Tidak melewati authorization backend.
5. Tidak membuat tabel database tanpa memahami relasinya.
6. Tidak melakukan perubahan besar tanpa menguji fitur sebelumnya.
7. Setiap phase harus menghasilkan kode yang dapat dijalankan.
8. Setiap phase harus memiliki dokumentasi perubahan.
9. Setiap phase harus memiliki checklist pengujian.
10. Tidak mengorbankan keamanan demi mempercepat pengerjaan.

---

## Final Project Definition

**CloudDesk adalah enterprise-oriented IT Service Management Platform yang dibangun menggunakan Next.js, Laravel REST API, dan MySQL, dengan pendekatan modular, secure-by-design, premium enterprise UI/UX, serta zero-budget development strategy.**

Dokumen ini menjadi acuan utama seluruh tahap pengembangan berikutnya.

**Status:** System Blueprint v1.0 — Planning Baseline.