# Perfecting Centre Church app

Monorepo for the Perfecting Centre Church app.

- `apps/web` — Angular PWA (public site, member app, admin) on port 4200.
- `apps/api` — Express + MongoDB API under `/api/v1` on port 4000.
- The existing Bible Reader (`../bible-reader`) is built to static files and served at `/bible/` on the same origin, and embedded in the app with an iframe (see `../docs/BIBLE_READER_INTEGRATION.md`).

## Setup

1. Node 20+ (built on Node 26). Run `npm install` in this folder (installs both workspaces).
2. Copy `apps/api/.env.example` to `apps/api/.env` and fill in `MONGODB_URI` (Atlas free tier) and the JWT secrets.
3. `npm run seed` creates the sample data (names from the designs) and the demo logins.
4. `npm run dev:api` and `npm run start:web`, open http://localhost:4200.

## Demo logins (after seed)

| Role | Login | Password |
|---|---|---|
| Pastor | pastor@perfectingsaints.org | `Pastor#2026` |
| Admin | admin@perfectingsaints.org | `Admin#2026` |
| Treasurer | treasury@perfectingsaints.org | `Treasury#2026` |
| Member | thandi@example.com | `Member#2026` |

Cell numbers are in E.164 (`+27820000001` etc.), see the seed output.

## Notes

- `POST /api/v1/admin/backup` needs `mongodump` on the PATH (MongoDB Database Tools). Without it the endpoint returns a clear 501 and the rest of the app keeps working.
- Push notifications are optional; without VAPID keys the API skips sending and logs.
- WhatsApp is only ever a `wa.me` share link, never an API.
