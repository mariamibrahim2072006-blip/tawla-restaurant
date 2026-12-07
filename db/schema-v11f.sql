-- Phase 10 slice G: an earned-points row is marked once it has been expired.
alter table loyalty_transactions add column if not exists expired_at timestamptz;
