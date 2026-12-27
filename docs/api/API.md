# API Reference — CloudDesk backend

Base URL: `/api/v1`. Auth: session cookie `cd_session` (HttpOnly). Unsafe methods (POST/PUT/PATCH/DELETE) need header `X-CSRF-Token` (value from the login / `GET /auth/me` response) and an `Origin` equal to `FRONTEND_URL`.

Success: `{success:true,message,data[,meta,links]}` · Error: `{success:false,message,errors|null}` (validation = HTTP 422).

Generated from the controllers. Some controllers declare the permission once on the class (e.g. `audit-logs` → `audit_logs.view`, `users`, `roles`), shown empty here. The permission column shows `@RequirePermissions`; `public` means no login; empty means any signed-in user (further scoped in the service).

| Method | Path | Permission |
|---|---|---|
| GET | `/health` | public |
| GET | `/assets` |  |
| POST | `/assets` | `assets.create` |
| GET | `/assets/:id` |  |
| PUT | `/assets/:id` | `assets.update` |
| PATCH | `/assets/:id/status` | `assets.update` |
| POST | `/assets/:id/assign` | `assets.assign` |
| POST | `/assets/:id/return` | `assets.assign` |
| GET | `/assets/:id/assignments` | `assets.view` |
| GET | `/assets/:id/maintenance` | `assets.view` |
| POST | `/assets/:id/maintenance` | `assets.maintenance` |
| PUT | `/assets/:id/maintenance/:maintenanceId` | `assets.maintenance` |
| GET | `/audit-logs` |  |
| GET | `/audit-logs/:id` |  |
| POST | `/auth/login` | public |
| POST | `/auth/logout` |  |
| GET | `/auth/me` |  |
| POST | `/auth/forgot-password` | public |
| POST | `/auth/reset-password` | public |
| PUT | `/auth/password` |  |
| GET | `/departments` | `departments.view` |
| POST | `/departments` | `departments.manage` |
| GET | `/departments/:id` | `departments.view` |
| PUT | `/departments/:id` | `departments.manage` |
| DELETE | `/departments/:id` | `departments.manage` |
| GET | `/knowledge/categories` |  |
| POST | `/knowledge/categories` | `knowledge.manage` |
| GET | `/knowledge/articles` |  |
| POST | `/knowledge/articles` | `knowledge.manage` |
| GET | `/knowledge/articles/:id` |  |
| PUT | `/knowledge/articles/:id` | `knowledge.manage` |
| DELETE | `/knowledge/articles/:id` | `knowledge.manage` |
| PATCH | `/knowledge/articles/:id/publish` | `knowledge.manage` |
| PATCH | `/knowledge/articles/:id/archive` | `knowledge.manage` |
| GET | `/notifications` |  |
| GET | `/notifications/unread-count` |  |
| PATCH | `/notifications/read-all` |  |
| PATCH | `/notifications/:id/read` |  |
| DELETE | `/notifications/:id` |  |
| GET | `/dashboard/overview` |  |
| GET | `/dashboard/ticket-statistics` |  |
| GET | `/dashboard/ticket-trends` |  |
| GET | `/dashboard/asset-statistics` |  |
| GET | `/dashboard/sla-performance` |  |
| GET | `/dashboard/recent-activities` |  |
| GET | `/reports/tickets` |  |
| GET | `/reports/sla` |  |
| GET | `/reports/assets` |  |
| GET | `/reports/technicians` |  |
| GET | `/reports/departments` |  |
| GET | `/reports/export` | `reports.export` |
| GET | `/settings` | `settings.view` |
| GET | `/settings/:key` | `settings.view` |
| PUT | `/settings/:key` | `settings.manage` |
| GET | `/tickets` |  |
| POST | `/tickets` | `tickets.create` |
| GET | `/tickets/:id` |  |
| PUT | `/tickets/:id` |  |
| PATCH | `/tickets/:id/status` | `tickets.change_status` |
| POST | `/tickets/:id/assign` | `tickets.assign` |
| POST | `/tickets/:id/unassign` | `tickets.assign` |
| POST | `/tickets/:id/resolve` | `tickets.resolve` |
| POST | `/tickets/:id/close` | `tickets.close` |
| POST | `/tickets/:id/reopen` | `tickets.reopen` |
| POST | `/tickets/:id/cancel` | `tickets.cancel` |
| POST | `/tickets/:id/sla/pause` | `sla.pause` |
| POST | `/tickets/:id/sla/resume` | `sla.pause` |
| GET | `/tickets/:id/sla/pauses` | `sla.view` |
| GET | `/tickets/:id/comments` |  |
| POST | `/tickets/:id/comments` | `tickets.comment` |
| GET | `/tickets/:id/history` |  |
| GET | `/tickets/:id/attachments` | `tickets.attachments` |
| GET | `/tickets/:id/attachments/:attachmentId/download` | `tickets.attachments` |
| DELETE | `/tickets/:id/attachments/:attachmentId` | `tickets.attachments` |
