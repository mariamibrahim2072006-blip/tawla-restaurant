-- Phase 5 (section 8) — partial payments.
-- A bill can be settled in more than one go: the order keeps the total and records
-- how much of it has actually been taken, so the rest can be collected later.
-- Additive and safe to re-run.

alter table orders add column if not exists amount_paid numeric(12,2) not null default 0;
