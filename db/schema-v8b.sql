-- Phase 8 slice B — attendance depth: breaks, lateness, absence, overtime.
-- Idempotent.

-- The day an attendance row belongs to, so an absence can be recorded without a clock-in.
alter table attendance add column if not exists work_date date;
update attendance set work_date = (check_in at time zone 'Africa/Cairo')::date where work_date is null;
create index if not exists attendance_work_date_idx on attendance (work_date, employee_id);

alter table attendance add column if not exists break_minutes int not null default 0;
alter table attendance add column if not exists overtime_minutes int not null default 0;
alter table attendance add column if not exists scheduled_start timestamptz;
alter table attendance add column if not exists scheduled_end timestamptz;
alter table attendance add column if not exists day_status text not null default 'present';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'attendance_day_status_check') then
    alter table attendance add constraint attendance_day_status_check
      check (day_status in ('present', 'late', 'absent', 'leave', 'off'));
  end if;
end $$;

create table if not exists attendance_breaks (
  id serial primary key,
  attendance_id int not null references attendance(id) on delete cascade,
  employee_id int not null references employees(id) on delete cascade,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  minutes int,
  reason text,
  created_at timestamptz not null default now()
);
create index if not exists attendance_breaks_att_idx on attendance_breaks (attendance_id);

-- Grace periods in one row so the rules are visible and adjustable.
create table if not exists hr_settings (
  id int primary key default 1,
  grace_minutes int not null default 10,
  overtime_grace_minutes int not null default 10,
  updated_at timestamptz not null default now()
);
insert into hr_settings (id) values (1) on conflict (id) do nothing;

-- Two shifts so lateness and overtime have something to measure against.
insert into shifts (branch_id, name, starts_at, ends_at)
select (select id from branches order by id limit 1), v.name, v.s, v.e
from (values ('صباحي', '10:00'::time, '18:00'::time), ('مسائي', '16:00'::time, '00:00'::time)) as v(name, s, e)
where not exists (select 1 from shifts);

-- Every active employee is on the morning shift for the next week, so the
-- attendance screen has a schedule to check against.
insert into employee_shifts (employee_id, shift_id, work_date, starts_at, ends_at, status)
select e.id, s.id, d::date,
       ((d::date + s.starts_at) at time zone 'Africa/Cairo'),
       ((d::date + case when s.ends_at <= s.starts_at then s.ends_at + interval '1 day' else s.ends_at end) at time zone 'Africa/Cairo'),
       'scheduled'
from employees e
cross join (select * from shifts order by id limit 1) s
cross join generate_series((now() at time zone 'Africa/Cairo')::date, (now() at time zone 'Africa/Cairo')::date + 6, interval '1 day') d
where e.deleted_at is null and e.active
  and not exists (select 1 from employee_shifts es where es.employee_id = e.id and es.work_date = d::date);
