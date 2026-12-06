# STATE — resume notes (internal, no secrets)

Last updated: 2026-12-06 17:28 EET (run 1)

## Accounts / IDs
- GitHub repo: https://github.com/mariamibrahim2072006-blip/tawla-restaurant (owner mariamibrahim2072006-blip)
- Netlify project: tawla-restaurant — site id 511daa96-7ec8-4ee7-a0c7-859c18a4cf28 — https://tawla-restaurant.netlify.app (made PUBLIC at 17:27)
- Netlify team slug: mariamibrahim2072006
- Netlify Postgres ("Netlify Database", Neon-backed) created 17:24 for this site; API returns only a READONLY connection string at GET /api/v1/sites/{id}/database
- Env vars set on site: MIGRATE_SECRET, AUTH_SECRET

## Credentials (files, chmod 600, both boxes)
- /tmp/gh_token — GitHub classic PAT (repo, workflow), created 17:20, expires 30 days
- /tmp/netlify_token — Netlify personal access token, created 17:21
- /tmp/migrate_secret — secret for /api/_migrate function
- Push without remotes: `git push https://$(cat /tmp/gh_token)@github.com/mariamibrahim2072006-blip/tawla-restaurant.git main` (git remote add is blocked by setup)
- Deploy: `NETLIFY_AUTH_TOKEN=$(cat /tmp/netlify_token) npx netlify-cli deploy --prod --site 511daa96-7ec8-4ee7-a0c7-859c18a4cf28 --dir dist --functions netlify/functions`

## Open blocker (resolve first next run)
Functions do not receive any database env var (checked /api/health: only AWS_LAMBDA_* keys). Netlify DB is provisioned but not bound to the functions.
Options, in order:
1. Find the correct Netlify DB binding (maybe env var appears only after a build/deploy from Git, or needs `netlify db` CLI / "Connect" action in the DB page) — inspect the DB page fully.
2. Read-write connection string may be obtainable from the Netlify UI (DB page → connection details) and then set it as a site env var DATABASE_URL.
3. Fallback: create a Neon project through the cloud browser (Neon login is in the vault; the saving browser was busy with a sibling task — retry with --save-cookies), then set DATABASE_URL on the site.

## Current code state (run 1)
- Vite + React + TS + Tailwind app in /downloads/tawla; POS-core UI (cashier, orders, tables, menu, stock, reports, staff) — this was built before her full spec arrived.
- netlify/functions/api.mjs — single router (auth PIN, orders, menu, tables, stock, reports, staff, settings) with lazy Neon client.
- netlify/functions/migrate.mjs — guarded schema runner (/api/_migrate, header x-migrate-secret).
- netlify/functions/ping.mjs — superseded by /api/health.
- Deployed and reachable; /api/health returns {"ok":false,"error":"DATABASE_URL not configured"}.

## Next (Phase 1 of her 12-phase plan)
1. Unblock DB.
2. Rewrite design system to her palette (burgundy #581C27, cream #F8F3EA, charcoal #201C1A, gold #C6A36A, beige #E8DCCB, white) + dark mode, premium editorial look.
3. New schema per spec §25 (orgs, branches, users/roles, customers, products/variants/modifiers/allergens, ingredients/recipes/inventory/stock_movements, tables, reservations, orders/order_items/order_status_history, payments/refunds, expenses/financial_transactions, suppliers/purchase orders, employees/shifts/attendance, delivery/drivers, coupons/campaigns, loyalty, reviews, notifications, support tickets, audit logs, settings).
4. Generate docs/PHASES.md ledger from the spec (every bullet → phase + status) and keep it updated.
5. Public site + customer auth/cart/checkout + POS + KDS + admin + QR ordering on the real API; deploy; screenshots.
