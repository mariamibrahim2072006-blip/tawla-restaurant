-- Phase 8 slice D — payroll: runs, items, bonuses, deductions, payslips.
-- payroll_runs and payroll_items already exist from schema-v2. Idempotent.

alter table payroll_runs add column if not exists note text;
alter table payroll_runs add column if not exists approved_by int;
alter table payroll_runs add column if not exists approved_at timestamptz;
alter table payroll_runs add column if not exists total_gross numeric;
alter table payroll_runs add column if not exists total_deductions numeric;
alter table payroll_runs add column if not exists total_net numeric;

alter table payroll_items add column if not exists base numeric;
alter table payroll_items add column if not exists overtime_pay numeric default 0;
alter table payroll_items add column if not exists overtime_minutes int default 0;
alter table payroll_items add column if not exists absence_deduction numeric default 0;
alter table payroll_items add column if not exists bonus numeric default 0;
alter table payroll_items add column if not exists other_deduction numeric default 0;
alter table payroll_items add column if not exists days_present numeric default 0;
alter table payroll_items add column if not exists days_absent numeric default 0;
alter table payroll_items add column if not exists days_leave numeric default 0;
alter table payroll_items add column if not exists hours numeric default 0;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'payroll_runs_status_check') then
    alter table payroll_runs add constraint payroll_runs_status_check
      check (status in ('draft', 'approved', 'paid', 'cancelled'));
  end if;
end $$;

create table if not exists payroll_adjustments (
  id serial primary key,
  run_id int not null references payroll_runs(id) on delete cascade,
  employee_id int not null references employees(id) on delete cascade,
  kind text not null check (kind in ('bonus', 'deduction')),
  label text not null,
  amount numeric not null check (amount >= 0),
  created_by int,
  created_at timestamptz not null default now()
);
create index if not exists payroll_adjustments_run_idx on payroll_adjustments (run_id, employee_id);

create unique index if not exists payroll_runs_period_unique on payroll_runs (period_start, period_end);
create unique index if not exists payroll_items_run_emp_unique on payroll_items (run_id, employee_id);
