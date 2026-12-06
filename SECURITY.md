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

## Not built yet (and when)

| Gap | Risk today | Phase |
| --- | --- | --- |
| PINs are stored in plain text in `staff.pin` / `users.pin_hash` | Anyone with database access can read every PIN. PINs are short and low-value, but this must not survive. | Phase 2 replaces them with scrypt hashes and a rehash-on-login path. |
| No password login, MFA, OTP, email verification, reset flow | Staff sign in with a 4-digit PIN only. | Phase 2 |
| No RBAC enforcement beyond the `role` column | A cashier can call a manager route. | Phase 2 (`roles`, `permissions`, `role_permissions` tables are in place) |
| No rate limiting / lockout | PIN brute force is possible. Mitigation in Phase 2 (attempt counter + lockout columns already exist on `users`). | Phase 2 |
| No audit log writes yet | Privileged actions are not recorded. | Phase 2 |
| No CSRF tokens | The API is token-authenticated with no cookie session, so CSRF surface is currently nil; revisit if cookies are introduced. | Phase 2 |
| No file uploads | Nothing to secure yet. | Phase 7 |
| No payment gateway | No card data touches the app; card payments are recorded as a method, not processed. | Phase 4 |

## Client acceptance checks (section 33, item 19)

| # | Check | Status |
| --- | --- | --- |
| 1 | A customer cannot access another customer's orders | Open — customer accounts arrive in Phase 3 |
| 2 | A cashier cannot access payroll records | Open — Phase 2 RBAC |
| 3 | A branch manager cannot access unauthorized branches | Open — Phase 2 |
| 4 | A restaurant cannot access another tenant's data | Open — schema is tenant-scoped, enforcement per route in Phase 2 |
| 5 | Unauthorized API requests are rejected | Passes today: no token or a bad token returns 401 |
| 6 | Expired tokens cannot access protected endpoints | Passes today: expiry is inside the signed payload and checked |
| 7 | Repeated payment requests cannot create duplicate charges | Open — idempotency keys in Phase 4 |
| 8 | Invalid payment webhooks are rejected | Open — no gateway yet |
| 9 | Unauthorized refunds are blocked | Open — Phase 4 |
| 10 | Malicious file uploads are rejected | Open — Phase 7 |
| 11 | Sensitive information is never exposed in logs | Partial — the API logs no request bodies; verify again in Phase 12 |
| 12 | Database backups can be restored | Open — Neon point-in-time restore, tested in Phase 12 |
| 13 | Privileged actions are recorded in audit logs | Open — Phase 2 |
| 14 | MFA works for privileged accounts | Open — Phase 2 |
| 15 | Security tests find no unresolved critical vulnerabilities | Open — Phase 12 |

## Reporting

A security issue in this system should go to the owner directly. There is no public
bug bounty and no security contact address.
