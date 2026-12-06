-- Phase 8 slice C — shift planning, swapping, leave requests, holidays.
-- shifts and employee_shifts already exist from schema-v2. Idempotent.

alter table employee_shifts add column if not exists note text;
alter table employee_shifts add column if not exists created_by int;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'employee_shifts_status_check') then
    alter table employee_shifts add constraint employee_shifts_status_check
      check (status in ('scheduled', 'swapped', 'cancelled', 'worked', 'absent'));
  end if;
end $$;

create unique index if not exists employee_shifts_unique_day on employee_shifts (employee_id, work_date);

create table if not exists shift_swaps (
  id serial primary key,
  employee_shift_id int not null references employee_shifts(id) on delete cascade,
  from_employee_id int not null references employees(id) on delete cascade,
  to_employee_id int not null references employees(id) on delete cascade,
  work_date date not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  note text,
  decided_by int,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists shift_swaps_date_idx on shift_swaps (work_date, status);

create table if not exists leave_requests (
  id serial primary key,
  employee_id int not null references employees(id) on delete cascade,
  kind text not null default 'annual' check (kind in ('annual', 'sick', 'unpaid', 'emergency', 'maternity', 'other')),
  from_date date not null,
  to_date date not null,
  days int,
  reason text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  decided_by int,
  decided_at timestamptz,
  decision_note text,
  created_at timestamptz not null default now()
);
create index if not exists leave_requests_emp_idx on leave_requests (employee_id, from_date);

create table if not exists holidays (
  id serial primary key,
  name text not null,
  holiday_date date not null,
  kind text not null default 'public' check (kind in ('public', 'religious', 'company')),
  branch_id int references branches(id) on delete set null,
  paid boolean not null default true,
  created_at timestamptz not null default now(),
  unique (name, holiday_date)
);

-- A few Egyptian holidays so the calendar is not empty.
insert into holidays (name, holiday_date, kind) values
  ('عيد الفطر', '2027-03-20', 'religious'),
  ('عيد الأضحى', '2027-05-27', 'religious'),
  ('ثورة ٢٥ يناير', '2027-01-25', 'public'),
  ('عيد العمال', '2027-05-01', 'public')
on conflict (name, holiday_date) do nothing;
