# STATE — where the build is right now

Last updated: 2026-12-06 17:50 EET

## Live

- App: https://tawla-restaurant.vercel.app (Vercel project `tawla-restaurant`, team mariam-b9a6)
- API: same origin under `/api/*` — one serverless function, `api/index.js`
- Database: Neon project `delicate-truth-47802984`, database `tawla`
- Repo: https://github.com/mariamibrahim2072006-blip/tawla-restaurant

## Verified working (checked against the live site, not assumed)

- `GET /api/health` → 200, returns the database time
- `POST /api/auth/login` with a PIN → 200, signed token
- `GET /api/bootstrap` → menu, tables, staff, settings, low stock
- `POST /api/orders`, `POST /api/orders/:id/pay`, `/cancel` → real rows (ORD-1091, ORD-1092 tested end to end in the browser)
- Reports summary: today's totals, payment mix, 14-day trend, best sellers, hourly sales
- Stock adjust writes a movement; low-stock list drives the header badge
- Design system: brand palette, Amiri + Cairo, light and dark themes with a toggle

## Phase status

Phase 1 (architecture, database, design system) — in progress, nearly done.
See `docs/PHASES.md` for every spec item with its phase and status, and
`docs/ledger-status.json` for the machine-readable version.

Done in Phase 1:
- `db/schema-v2.sql`: 58 tables covering all 45 models of spec section 25, with
  foreign keys, check constraints, indexes, timestamps, soft deletes, triggers.
- `scripts/db-migrate.mjs`: idempotent SQL runner (handles `$$` blocks); applied
  92 statements to the live database.
- Seeded org `tawla`, main branch, 7 roles, 14 permissions; v1 staff copied into
  `users` and v1 orders attached to the main branch.
- Design system: palette variables for light and dark, Amiri display + Cairo body,
  shared component classes, theme toggle, editorial login screen.
- `docs/PHASES.md` ledger, `SECURITY.md`, this file.

## Phase 2 progress

- RBAC is live: `ROLE_PERMISSIONS` in `netlify/functions/api.mjs` maps every route to a
  permission key and the role in the signed token decides. A cashier token gets 403 on
  reports, staff, menu edits, stock changes and settings; it still reads orders, menu,
  tables and stock, and can create and pay orders.
- `GET /api/bootstrap` returns the caller's permission list; the UI hides navigation the
  role cannot use and refuses to render those pages.
- Verified with PIN 1234 (manager, 3 staff visible) and PIN 2345 (cashier, 1 staff visible).
- PINs are hashed with scrypt (per-PIN salt, constant-time compare). Every stored PIN was
  migrated in place; `select count(*) from staff where pin is not null` returns 0.
- Login throttle: 10 failures from one IP in 10 minutes returns 429 (`login_attempts`).
- Audit log writes: `auth.login`, `auth.login.failed`, `auth.login.throttled`,
  `authz.denied` (with actor, route, permission, IP).

## Next (Phase 2)

1. Replace plain-text PINs with scrypt hashes, add lockout after failed attempts. (RBAC itself is done.)
2. Password login for managers, sessions table, logout-everywhere, audit log writes.
3. RBAC enforcement per route from `roles`/`permissions`.
4. Move API handlers onto the v2 tables (`users`, `branches`, `system_settings`).

## How to work on it

```
cd /downloads/tawla
npm install
npm run dev            # front end only, talks to the deployed API
npm run build          # must pass before any deploy
npx vercel deploy --prod --token "$(cat /tmp/vercel_token)" --yes
DATABASE_URL=<neon tawla url> node scripts/db-migrate.mjs db/schema-v2.sql
python3 scripts/gen-ledger.py    # regenerate docs/PHASES.md
```

## Known gaps

- Cashier checkout requires a table for dine-in orders (by design); takeaway skips it.
- Reports date picker uses a single day; range presets are fixed (today / 7 / 14).
- Per-staff lockout and logout-everywhere are still open (throttle is per IP today).
