-- Section 7: table reservations. The table itself has existed since section 25;
-- this adds what a real booking needs: a public code, an end time, VIP/deposit,
-- an event trail, and a database guarantee that one table cannot be double booked.
create extension if not exists btree_gist;

alter table reservations add column if not exists code text;
alter table reservations add column if not exists ends_at timestamptz;
alter table reservations add column if not exists vip boolean not null default false;
alter table reservations add column if not exists deposit numeric(12,2) not null default 0;
alter table reservations add column if not exists deposit_paid boolean not null default false;
alter table reservations add column if not exists zone_pref text;
alter table reservations add column if not exists reminder_at timestamptz;
alter table reservations add column if not exists seated_at timestamptz;
alter table reservations add column if not exists cancelled_reason text;

update reservations
   set ends_at = reserved_at + (coalesce(duration_min, 90) || ' minutes')::interval
 where ends_at is null;
update reservations set code = 'RES-' || id where code is null;
alter table reservations alter column ends_at set not null;
create unique index if not exists reservations_code_key on reservations (code);
create index if not exists reservations_day_idx on reservations (branch_id, reserved_at);
create index if not exists reservations_status_idx on reservations (status);

-- Overlap is refused by the database, not by a check the app might skip under load.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'reservations_no_double_booking') then
    alter table reservations
      add constraint reservations_no_double_booking
      exclude using gist (
        table_id with =,
        tstzrange(reserved_at, ends_at) with &&
      ) where (table_id is not null and status in ('pending', 'confirmed', 'seated'));
  end if;
end $$;

create table if not exists reservation_events (
  id serial primary key,
  reservation_id int not null references reservations(id) on delete cascade,
  from_status text,
  to_status text,
  actor_user_id int references users(id) on delete set null,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists reservation_events_res_idx on reservation_events (reservation_id, created_at);

-- A waiting-list entry has no table yet: it is a guest on the floor, not a booking.
alter table reservations drop constraint if exists reservations_status_check;
alter table reservations add constraint reservations_status_check
  check (status in ('pending', 'confirmed', 'seated', 'completed', 'no_show', 'cancelled', 'waiting'));
