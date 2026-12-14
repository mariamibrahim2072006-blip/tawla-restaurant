-- Phase 5 (section 10) — the waiter app.
-- A table now has one waiter responsible for it and a status that covers the whole
-- service cycle (free, reserved, occupied, waiting for food, waiting for payment,
-- cleaning), and a waiter can raise a request the desk answers: assistance,
-- cleaning or the bill. Additive and safe to re-run.

alter table dining_tables add column if not exists waiter_id int references staff(id) on delete set null;
alter table dining_tables add column if not exists status_changed_at timestamptz;

create table if not exists service_requests (
  id serial primary key,
  table_id int references dining_tables(id) on delete cascade,
  kind text not null default 'assistance',
  note text,
  status text not null default 'open',
  raised_by int references staff(id) on delete set null,
  acked_by int references staff(id) on delete set null,
  acked_at timestamptz,
  done_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists service_requests_open_idx on service_requests (status, created_at desc);
create index if not exists dining_tables_waiter_idx on dining_tables (waiter_id);
