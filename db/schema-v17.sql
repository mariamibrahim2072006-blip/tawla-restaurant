-- Phase 5 (section 8) — the cash drawer.
-- One row per shift: what the drawer started with, what the till counted at the end,
-- and what the cash takings in between say it should have held. Additive, safe to re-run.

create table if not exists cash_shifts (
  id serial primary key,
  branch_id int references branches(id) on delete set null,
  opened_by int references staff(id) on delete set null,
  opened_at timestamptz not null default now(),
  opening_float numeric(12,2) not null default 0,
  closed_at timestamptz,
  closed_by int references staff(id) on delete set null,
  counted_cash numeric(12,2),
  expected_cash numeric(12,2),
  difference numeric(12,2),
  notes text
);
create index if not exists cash_shifts_open_idx on cash_shifts (closed_at, opened_at desc);
create index if not exists cash_shifts_branch_idx on cash_shifts (branch_id, opened_at desc);
