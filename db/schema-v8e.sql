-- Phase 8 slice E — evaluations, staff tasks, productivity, activity log.
-- audit_logs already records every action. Idempotent.

create table if not exists employee_evaluations (
  id serial primary key,
  employee_id int not null references employees(id) on delete cascade,
  period_start date,
  period_end date,
  rating int not null check (rating between 1 and 5),
  strengths text,
  improvements text,
  reviewer_id int,
  created_at timestamptz not null default now()
);
create index if not exists employee_evaluations_emp_idx on employee_evaluations (employee_id, created_at);

create table if not exists staff_tasks (
  id serial primary key,
  employee_id int not null references employees(id) on delete cascade,
  title text not null,
  description text,
  due_date date,
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high')),
  status text not null default 'pending' check (status in ('pending', 'in_progress', 'done', 'cancelled')),
  completed_at timestamptz,
  assigned_by int,
  created_at timestamptz not null default now()
);
create index if not exists staff_tasks_emp_idx on staff_tasks (employee_id, status, due_date);
