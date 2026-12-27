# Baseline design documents (v1.0)

Salinan asli dokumen desain Stage 1 sampai 2.4, tidak diubah isinya:

| File | Tahap |
| --- | --- |
| `SYSTEM_BLUEPRINT_v1.0.md` | Stage 1, System Blueprint |
| `DATABASE_AND_API_DESIGN_v1.0.md` | Stage 2.1, desain database dan API awal |
| `DATABASE_SCHEMA_v1.0.md` | Stage 2.2, spesifikasi skema detail (30 tabel) |
| `API_CONTRACT_v1.0.md` | Stage 2.3, kontrak API |
| `FINAL_DESIGN_REVIEW_v1.0.md` | Stage 2.4, final design review |

**Perhatian: sebagian isi sudah tidak berlaku.** Dokumen-dokumen ini ditulis
untuk Laravel + MySQL + Sanctum. Pada 2026-12-16 stack diganti menjadi
NestJS + PostgreSQL ([ADR-0001](../architecture/ADR-0001-stack-nestjs-postgres.md)).

- Yang tetap berlaku: arsitektur frontend dan backend terpisah, REST `/api/v1`,
  format respons, role dan RBAC, aturan bisnis tiket, aset, dan SLA, keputusan
  UTC, single tenant, aturan soft delete selektif.
- Yang harus disesuaikan sebelum Stage 4: tipe data skema (MySQL ke PostgreSQL),
  bagian Sanctum pada autentikasi, istilah khusus Laravel (Form Request,
  Policy, Artisan, API Resource), dan struktur folder `backend/`.

Versi yang sudah disesuaikan (skema v1.1 dan kontrak API v1.1) akan ditaruh di
`docs/database/` dan `docs/api/` ketika dibuat.
