# Security — what is enforced today, what is not

This file is the honest record the client asked for (spec section 33). It says what
is actually in the code and database right now, what is planned and when, and which
checks are still open. Nothing here is a compliance claim: no third-party security
assessment has been done.

## Enforced now

| Control | Where | Notes |
| --- | --- | --- |
| Server-side authorization on every route | `api/index.js` | Every route except `GET /api/health` and `POST /api/auth/login` requires `Authorization: Bearer <token>`; the handler rejects with 401 before touching data. |
| Signed session token | `api/index.js` | HMAC-SHA256 over the staff record with an expiry; the secret lives in the `AUTH_SECRET` env var, never in the repo. |
| Parameterised SQL only | `api/index.js`, `db/*.sql` | Every query goes through the Neon tagged-template client; no string-built SQL anywhere. |
| Input validation | `api/index.js` | Types, required fields, numeric bounds and enum membership checked per route before writes. |
| Tenant / branch scoping | `db/schema-v2.sql` | `orgs` → `branches` → rows. Orders, tables, inventory and settings carry `org_id`/`branch_id`; new endpoints filter by the caller's branch. |
| Secrets management | Vercel env vars | `TAWLA_DATABASE_URL`, `AUTH_SECRET`. `.env` files are git-ignored; no credential appears in the repo. |
| Audit-ready schema | `audit_logs`, `order_status_history` | Tables and indexes exist; writes are wired in Phase 2 and Phase 6. |
| Soft deletion | `deleted_at` columns | Orders, customers, users, menu and inventory rows are never hard-deleted by the app. |
| PIN hashing | `api/index.js` (`hashPin`, `pinMatches`) | scrypt with a per-PIN salt, constant-time compare. Every stored PIN was migrated in place; no plain-text PIN remains in the database. |
| Role-based access control | `ROLE_PERMISSIONS` + `permissionFor()` | Every route maps to a permission key and the role in the signed token decides, before any query runs. A cashier gets 403 on reports, staff, menu edits, stock changes and settings. |
| Login throttling | `login_attempts` table | Ten failed attempts from one address within ten minutes returns 429. |
| Audit log writes | `audit_logs` | Logins, failed logins, throttled logins and every authorization denial are recorded with actor, route, permission and IP. |
| Kitchen permission split | `kitchen.read` / `kitchen.write` in `ROLE_PERMISSIONS` + `permissionFor()` | A cook can move orders through preparation but gets 403 on creating an order, cancelling, staff, reports and settings. Verified 2026-12-06 against the live API. |
| Order status trail | `order_status_history` | Every order status change (POS or kitchen) writes from_status, to_status, actor and time. **Corrected 2026-12-07:** the insert passed a staff id into a column that references `users(id)`, so the foreign key rejected it and the error was swallowed — no history row was ever written. The actor is now resolved to a user (or stored as null) and the write is covered by the QA suite. |
| Security headers | `vercel.json` | `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, HSTS and a CSP that allows only the app itself plus Google Fonts. Added 2026-12-07; verified on the live host. |
| Payment concurrency | `POST /orders/:id/pay` | Payment is claimed with one conditional `update … where status <> 'paid' returning id`, so two simultaneous payments cannot both succeed. Covered by a parallel-request test. |

## Not built yet (and when)

| Gap | Risk today | Phase |
| --- | --- | --- |

| No password login, MFA, OTP, email verification, reset flow | Staff sign in with a 4-digit PIN only. | Phase 2 |
| Four roles have no screen yet | Waiter, accountant and driver have permission sets but no dedicated screens. The kitchen role has its board. | Phases 5, 8, 9 |
| Per-staff lockout is not implemented | Throttling is per IP, so a distributed attack is not slowed. | Phase 2 |
| Privileged writes are not all audited | Logins, denials, kitchen item/order status changes are recorded; menu, stock and staff edits are not yet. | Phase 12 |
| No CSRF tokens | The API is token-authenticated with no cookie session, so CSRF surface is currently nil; revisit if cookies are introduced. | Phase 2 |
| No file uploads | Nothing to secure yet. | Phase 7 |
| No payment gateway | No card data touches the app; card payments are recorded as a method, not processed. | Phase 4 |

## Client acceptance checks (section 33, item 19)

| # | Check | Status |
| --- | --- | --- |
| 1 | A customer cannot access another customer's orders | Open — customer accounts arrive in Phase 3 |
| 2 | A cashier cannot access payroll records | Passes: cashier token gets 403 on `/api/staff` and every finance route |
| 3 | A branch manager cannot access unauthorized branches | Open — Phase 2 |
| 4 | A restaurant cannot access another tenant's data | Open — schema is tenant-scoped, enforcement per route in Phase 2 |
| 5 | Unauthorized API requests are rejected | Passes: no token or a bad token returns 401; a valid token without the permission returns 403 |
| 6 | Expired tokens cannot access protected endpoints | Passes today: expiry is inside the signed payload and checked |
| 7 | Repeated payment requests cannot create duplicate charges | Open — idempotency keys in Phase 4 |
| 8 | Invalid payment webhooks are rejected | Open — no gateway yet |
| 9 | Unauthorized refunds are blocked | Open — Phase 4 |
| 10 | Malicious file uploads are rejected | Open — Phase 7 |
| 11 | Sensitive information is never exposed in logs | Partial — the API logs no request bodies; verify again in Phase 12 |
| 12 | Database backups can be restored | Open — Neon point-in-time restore, tested in Phase 12 |
| 13 | Privileged actions are recorded in audit logs | Partial: logins, failed logins and authorization denials are recorded; data-changing actions come in Phase 6 |
| 14 | MFA works for privileged accounts | Open — Phase 2 |
| 15 | Security tests find no unresolved critical vulnerabilities | Open — Phase 12 |

## Reporting

A security issue in this system should go to the owner directly. There is no public
bug bounty and no security contact address.

## Section 33 audit — Phase 12 (2026-12-07)

The audit was run as executable tests, not as a checklist. `npm run qa` exercises the
security items against the live host and her real database; the security-relevant ones are:

| Spec item | What was verified |
| --- | --- |
| §33.4 API security | Every route needs a session except `/public/*`, `/auth/login`, `/health`, `/cron/*`; a forged or expired token is rejected with 401; an unknown route is denied (403) rather than reaching a query; 69 GET routes answer without a 5xx. |
| §33.2 RBAC | Cashier cannot read finance or payroll; waiter cannot change settings; kitchen cannot read payments or pay an order; accountant cannot create an order; cashier cannot open the platform console. All enforced server-side by role in the signed token. |
| §33.9 Financial protection | Two simultaneous payments on one order produce exactly one payment row and one balanced journal entry; a discount larger than the bill cannot make the total negative; a refund is capped at what remains on the payment and refused when nothing remains; every paid order has a payment row; every journal entry balances. |
| §33.12 Audit logs | Logins, failed logins, throttled logins, authorization denials, order status moves, kitchen item moves, delivery assignment and refunds are written to `audit_logs` with actor, IP and metadata. |
| §33.13 Suspicious activity | Login throttling (10 failures per address in 10 minutes → 429) and the public order limit (5 orders per address in 10 minutes → 429) both verified live. |
| §33.6 Database security | Parameterised SQL only (no string-built query anywhere in the API); database reachable only with the connection string in Vercel env vars; branch stock invariant (no negative quantity, ingredient totals equal the sum of branch stock) asserted by the suite. |
| §33.15 Backup & recovery | Neon point-in-time restore plus `npm run backup` (logical JSON snapshot); procedure documented in `docs/RECOVERY.md`. |
| §33.16 Security testing | This audit is repeatable: `npm run qa` and `docs/qa-last-run.json`. |

### Still open (not built, and not claimed)

| Item | State |
| --- | --- |
| MFA, email OTP, authenticator apps, password reset, email verification | Not built. Login is PIN + signed token. |
| Session revocation / logout from all devices | Not built. Tokens expire after 30 days; changing `AUTH_SECRET` invalidates all of them. |
| Suspicious-login detection and login notifications | Only the address throttle exists. |
| File uploads | There is no upload endpoint; images are referenced by URL, so the upload attack surface does not exist yet. |
| Tenant isolation | Single restaurant. Branch scoping exists; organization-level isolation for multiple tenants does not. |
| Incident response and compliance (PCI, GDPR) | Not assessed. No third-party security review has been done. |
