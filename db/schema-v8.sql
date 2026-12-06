-- Phase 8 — employee records, documents and attendance.
-- The employees / shifts / employee_shifts / attendance / payroll tables already
-- exist from schema-v2; this adds the HR fields the spec asks for and seeds an
-- employee record for every existing staff login.
-- Idempotent.

alter table employees add column if not exists full_name text;
alter table employees add column if not exists phone text;
alter table employees add column if not exists address text;
alter table employees add column if not exists department text;
alter table employees add column if not exists status text not null default 'active';
alter table employees add column if not exists emergency_name text;
alter table employees add column if not exists notes text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'employees_status_check') then
    alter table employees add constraint employees_status_check
      check (status in ('active', 'on_leave', 'suspended', 'terminated'));
  end if;
end $$;

create table if not exists employee_documents (
  id serial primary key,
  employee_id int not null references employees(id) on delete cascade,
  title text not null,
  kind text,
  reference text,
  issued_on date,
  expires_on date,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists employee_documents_emp_idx on employee_documents (employee_id);

-- One employee record per staff login, so attendance and payroll have someone to point at.
insert into employees (user_id, branch_id, position, hire_date, full_name, status)
select u.id, (select id from branches order by id limit 1), u.role, current_date - 90, u.name, 'active'
from users u
where not exists (select 1 from employees e where e.user_id = u.id and e.deleted_at is null);
