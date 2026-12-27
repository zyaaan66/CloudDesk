# CloudDesk Frontend

Next.js 16 (App Router, React 19, Tailwind CSS 4) + TypeScript. Berbicara dengan API NestJS di
`../backend` lewat REST (`/api/v1`) memakai satu klien: `src/lib/api-client.ts`.

## Struktur

```text
src/
├── app/                 Rute App Router. (app)/ = area terlindungi, login/ = publik
├── components/          ui/ (primitif), layout lewat features/shell, charts/, forms/
├── features/            Satu folder per modul (tickets, assets, sla, knowledge, ...)
├── hooks/               use-api-query, use-mutation, use-submit
├── lib/                 api-client, format tanggal, mappers label, navigasi berbasis izin
├── services/            Satu file per modul backend (fungsi typed per endpoint)
├── styles/              clouddesk.css (desain Source A, tidak diubah), extras.css, globals.css
└── types/               api.ts (envelope) dan domain.ts (payload API)
```

## Perintah

```bash
npm install
npm run dev          # http://localhost:3000
npm run typecheck    # next typegen && tsc --noEmit
npm run lint
npm run build        # set NEXT_PUBLIC_API_URL dulu; nilainya ditanam ke bundle
npm start
```

## Aturan kerja

- Kode status/prioritas/SLA dari backend adalah kebenaran (`in_progress`, `high`, `on_track`);
  label tampilan dibuat di `lib/mappers.ts`.
- Tombol aksi tiket mengikuti `allowed_actions` dari backend; SLA tidak pernah dihitung di frontend.
- Cek izin di frontend hanya untuk UX. Keamanan tetap di backend.
- Token CSRF hanya di memori; sesi memakai cookie HttpOnly `cd_session`.
- Next.js 16 punya API yang berbeda dari versi lama; baca `AGENTS.md` dan
  `node_modules/next/dist/docs/` sebelum mengubah routing atau caching.
