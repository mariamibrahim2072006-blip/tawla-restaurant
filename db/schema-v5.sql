-- Phase 7 slice C — procurement depth: supplier categories and products,
-- purchase requests with an approval step, supplier invoices and payments,
-- delivery tracking, supplier performance inputs.
-- Idempotent.

-- supplier categories (s12-3) and lead time for performance (s12-12)
alter table suppliers add column if not exists category text;
alter table suppliers add column if not exists lead_time_days int;

-- what each supplier sells and at what price (s12-4)
create table if not exists supplier_products (
  id serial primary key,
  supplier_id int not null references suppliers(id) on delete cascade,
  ingredient_id int not null references ingredients(id) on delete cascade,
  unit text,
  unit_cost numeric(12,2) not null default 0,
  min_order numeric(12,3) not null default 0,
  is_preferred boolean not null default false,
  updated_at timestamptz not null default now(),
  unique (supplier_id, ingredient_id)
);
create index if not exists supplier_products_ingredient_idx on supplier_products (ingredient_id);

-- purchase requests and their approval step (s12-5, s12-7)
create table if not exists purchase_requests (
  id serial primary key,
  code text not null unique,
  branch_id int references branches(id) on delete set null,
  supplier_id int references suppliers(id) on delete set null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'ordered', 'cancelled')),
  total numeric(12,2) not null default 0,
  note text,
  requested_by int references users(id) on delete set null,
  decided_by int references users(id) on delete set null,
  decided_at timestamptz,
  decision_note text,
  purchase_order_id int references purchase_orders(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists purchase_requests_status_idx on purchase_requests (status, created_at desc);

create table if not exists purchase_request_items (
  id serial primary key,
  request_id int not null references purchase_requests(id) on delete cascade,
  ingredient_id int not null references ingredients(id) on delete restrict,
  qty numeric(12,3) not null default 0,
  unit_cost numeric(12,2) not null default 0
);

-- supplier invoices and the payments against them (s12-9, s12-11)
create table if not exists supplier_invoices (
  id serial primary key,
  supplier_id int not null references suppliers(id) on delete cascade,
  purchase_order_id int references purchase_orders(id) on delete set null,
  number text not null,
  issued_on date not null default current_date,
  due_on date,
  total numeric(12,2) not null default 0,
  status text not null default 'unpaid' check (status in ('unpaid', 'partial', 'paid', 'void')),
  note text,
  created_by int references users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (supplier_id, number)
);

create table if not exists supplier_payments (
  id serial primary key,
  invoice_id int not null references supplier_invoices(id) on delete cascade,
  amount numeric(12,2) not null default 0,
  method text not null default 'cash' check (method in ('cash', 'bank', 'card', 'cheque', 'wallet')),
  paid_on date not null default current_date,
  reference text,
  paid_by int references users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- delivery tracking on the purchase order (s12-13)
alter table purchase_orders add column if not exists delivery_status text not null default 'pending';
alter table purchase_orders add column if not exists received_at timestamptz;
alter table purchase_orders add column if not exists delivery_note text;

-- Every active staff member needs a matching users row: the token carries the
-- staff id, while purchase requests, invoices and payments reference users.
insert into users (org_id, branch_id, name, role, status)
select (select id from orgs order by id limit 1), (select id from branches order by id limit 1),
       s.name, s.role, 'active'
from staff s
where s.active = true
  and not exists (select 1 from users u where u.name = s.name and u.deleted_at is null);
