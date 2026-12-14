-- Phase 6 (sections 21 and 28) — the realtime channel and the staff notification centre.
-- Every change that another screen cares about is written here once, with its topic
-- and payload; the screens wait on this table instead of asking on a timer.
-- Additive and safe to re-run.

create table if not exists realtime_events (
  id bigserial primary key,
  branch_id int references branches(id) on delete set null,
  topic text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists realtime_events_created_idx on realtime_events (created_at);
create index if not exists realtime_events_topic_idx on realtime_events (topic, id);

-- Staff notifications live in the same table as the customer ones: one row per
-- person, so each staff member has their own unread count. dedupe_key stops the
-- same alert (low stock, for example) from repeating all day.
alter table notifications add column if not exists staff_id int references staff(id) on delete cascade;
alter table notifications add column if not exists branch_id int references branches(id) on delete set null;
alter table notifications add column if not exists link text;
alter table notifications add column if not exists dedupe_key text;

create index if not exists notifications_staff_idx on notifications (staff_id, created_at desc);
create unique index if not exists notifications_staff_dedupe_uidx on notifications (staff_id, dedupe_key);
