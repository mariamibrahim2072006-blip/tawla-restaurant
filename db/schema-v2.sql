-- TAWLA schema v2 — the full data model from spec section 25.
-- Additive and idempotent: the v1 tables (staff, menu_items, orders, ...) keep
-- serving the live POS while these tables come online phase by phase.
-- Conventions: serial ids, timestamptz, soft delete via deleted_at, text + check
-- constraints instead of enums (cheap to extend), money as numeric(12,2).

-- ---------------------------------------------------------------- helpers
create or replace function set_updated_at() returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

-- ---------------------------------------------------------------- tenancy
create table if not exists orgs (
  id serial primary key,
  name text not null,
  slug text not null unique,
  currency text not null default 'EGP',
  timezone text not null default 'Africa/Cairo',
  locale text not null default 'ar',
  logo_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists branches (
  id serial primary key,
  org_id int not null references orgs(id) on delete cascade,
  name text not null,
  code text not null,
  phone text,
  address text,
  city text,
  timezone text not null default 'Africa/Cairo',
  tax_rate numeric(5,2) not null default 14,
  service_rate numeric(5,2) not null default 12,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (org_id, code)
);

-- ---------------------------------------------------------------- identity
create table if not exists permissions (
  id serial primary key,
  key text not null unique,
  description text
);

create table if not exists roles (
  id serial primary key,
  org_id int references orgs(id) on delete cascade,
  key text not null,
  name text not null,
  description text,
  is_system boolean not null default false,
  created_at timestamptz not null default now(),
  unique (org_id, key)
);

create table if not exists role_permissions (
  role_id int not null references roles(id) on delete cascade,
  permission_id int not null references permissions(id) on delete cascade,
  primary key (role_id, permission_id)
);

create table if not exists users (
  id serial primary key,
  org_id int references orgs(id) on delete cascade,
  branch_id int references branches(id) on delete set null,
  name text not null,
  email text,
  phone text,
  password_hash text,
  pin_hash text,
  role text not null default 'cashier',
  status text not null default 'active' check (status in ('active', 'suspended', 'invited')),
  email_verified_at timestamptz,
  mfa_secret text,
  mfa_enabled boolean not null default false,
  failed_attempts int not null default 0,
  locked_until timestamptz,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create unique index if not exists users_email_key on users (lower(email)) where email is not null and deleted_at is null;
create unique index if not exists users_phone_key on users (phone) where phone is not null and deleted_at is null;
create index if not exists users_org_idx on users (org_id, branch_id);

create table if not exists user_roles (
  user_id int not null references users(id) on delete cascade,
  role_id int not null references roles(id) on delete cascade,
  branch_id int references branches(id) on delete cascade,
  primary key (user_id, role_id, branch_id)
);

create table if not exists sessions (
  id serial primary key,
  user_id int not null references users(id) on delete cascade,
  token_hash text not null unique,
  user_agent text,
  ip text,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  revoked_at timestamptz,
  expires_at timestamptz not null
);
create index if not exists sessions_user_idx on sessions (user_id, expires_at);

-- ---------------------------------------------------------------- people
create table if not exists employees (
  id serial primary key,
  user_id int references users(id) on delete set null,
  branch_id int not null references branches(id) on delete cascade,
  position text,
  hire_date date,
  salary numeric(12,2),
  salary_period text not null default 'month' check (salary_period in ('hour', 'day', 'month')),
  national_id text,
  emergency_phone text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists shifts (
  id serial primary key,
  branch_id int not null references branches(id) on delete cascade,
  name text not null,
  starts_at time not null,
  ends_at time not null,
  created_at timestamptz not null default now()
);

create table if not exists employee_shifts (
  id serial primary key,
  employee_id int not null references employees(id) on delete cascade,
  shift_id int references shifts(id) on delete set null,
  work_date date not null,
  starts_at timestamptz,
  ends_at timestamptz,
  status text not null default 'scheduled' check (status in ('scheduled', 'completed', 'missed', 'swapped')),
  created_at timestamptz not null default now()
);
create index if not exists employee_shifts_idx on employee_shifts (employee_id, work_date);

create table if not exists attendance (
  id serial primary key,
  employee_id int not null references employees(id) on delete cascade,
  check_in timestamptz,
  check_out timestamptz,
  method text not null default 'pin' check (method in ('pin', 'manual', 'device')),
  minutes_late int not null default 0,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists attendance_emp_idx on attendance (employee_id, check_in);

create table if not exists payroll_runs (
  id serial primary key,
  branch_id int not null references branches(id) on delete cascade,
  period_start date not null,
  period_end date not null,
  status text not null default 'draft' check (status in ('draft', 'approved', 'paid')),
  created_by int references users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (branch_id, period_start, period_end)
);

create table if not exists payroll_items (
  id serial primary key,
  run_id int not null references payroll_runs(id) on delete cascade,
  employee_id int not null references employees(id) on delete cascade,
  gross numeric(12,2) not null default 0,
  deductions numeric(12,2) not null default 0,
  net numeric(12,2) not null default 0,
  note text
);

-- ---------------------------------------------------------------- customers
create table if not exists customers (
  id serial primary key,
  org_id int references orgs(id) on delete cascade,
  name text not null,
  phone text,
  email text,
  birthday date,
  notes text,
  tags text[] not null default '{}',
  accepts_marketing boolean not null default false,
  password_hash text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create unique index if not exists customers_phone_key on customers (phone) where phone is not null and deleted_at is null;
create unique index if not exists customers_email_key on customers (lower(email)) where email is not null and deleted_at is null;

create table if not exists addresses (
  id serial primary key,
  customer_id int not null references customers(id) on delete cascade,
  label text,
  line1 text not null,
  line2 text,
  area text,
  city text,
  notes text,
  lat numeric(9,6),
  lng numeric(9,6),
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists addresses_customer_idx on addresses (customer_id);

-- ---------------------------------------------------------------- catalogue
create table if not exists allergens (
  id serial primary key,
  name text not null unique,
  icon text
);

create table if not exists modifier_groups (
  id serial primary key,
  org_id int references orgs(id) on delete cascade,
  name text not null,
  min_select int not null default 0,
  max_select int not null default 1,
  required boolean not null default false
);

create table if not exists modifiers (
  id serial primary key,
  group_id int not null references modifier_groups(id) on delete cascade,
  name text not null,
  price_delta numeric(10,2) not null default 0,
  active boolean not null default true
);

create table if not exists product_variants (
  id serial primary key,
  product_id int not null references menu_items(id) on delete cascade,
  name text not null,
  price_delta numeric(10,2) not null default 0,
  sku text,
  active boolean not null default true
);

create table if not exists product_modifier_groups (
  product_id int not null references menu_items(id) on delete cascade,
  group_id int not null references modifier_groups(id) on delete cascade,
  primary key (product_id, group_id)
);

create table if not exists product_allergens (
  product_id int not null references menu_items(id) on delete cascade,
  allergen_id int not null references allergens(id) on delete cascade,
  primary key (product_id, allergen_id)
);

-- ---------------------------------------------------------------- inventory
create table if not exists inventory_items (
  id serial primary key,
  org_id int references orgs(id) on delete cascade,
  branch_id int references branches(id) on delete cascade,
  name text not null,
  kind text not null default 'raw' check (kind in ('raw', 'finished', 'packaging', 'beverage', 'supply')),
  unit text not null default 'كجم',
  qty numeric(12,3) not null default 0,
  min_qty numeric(12,3) not null default 0,
  max_qty numeric(12,3),
  cost_per_unit numeric(12,2) not null default 0,
  expires_on date,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists inventory_items_org_idx on inventory_items (org_id, branch_id, kind);

create table if not exists inventory_batches (
  id serial primary key,
  item_id int not null references inventory_items(id) on delete cascade,
  batch_no text,
  qty numeric(12,3) not null default 0,
  unit_cost numeric(12,2) not null default 0,
  received_at timestamptz not null default now(),
  expires_on date,
  created_at timestamptz not null default now()
);
create index if not exists inventory_batches_item_idx on inventory_batches (item_id, expires_on);

create table if not exists recipe_lines (
  id serial primary key,
  product_id int not null references menu_items(id) on delete cascade,
  inventory_item_id int not null references inventory_items(id) on delete cascade,
  qty numeric(12,3) not null default 0,
  unit text,
  waste_pct numeric(5,2) not null default 0,
  version int not null default 1,
  unique (product_id, inventory_item_id, version)
);

create table if not exists waste_logs (
  id serial primary key,
  branch_id int references branches(id) on delete cascade,
  inventory_item_id int references inventory_items(id) on delete set null,
  qty numeric(12,3) not null default 0,
  reason text check (reason in ('expired', 'damaged', 'prep_loss', 'returned', 'other')),
  cost numeric(12,2) not null default 0,
  note text,
  logged_by int references users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- procurement
create table if not exists suppliers (
  id serial primary key,
  org_id int references orgs(id) on delete cascade,
  name text not null,
  contact_name text,
  phone text,
  email text,
  address text,
  payment_terms text,
  rating int check (rating between 1 and 5),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists purchase_orders (
  id serial primary key,
  branch_id int not null references branches(id) on delete cascade,
  supplier_id int not null references suppliers(id) on delete restrict,
  code text not null unique,
  status text not null default 'draft' check (status in ('draft', 'sent', 'partial', 'received', 'cancelled')),
  ordered_at timestamptz,
  expected_at date,
  total numeric(12,2) not null default 0,
  note text,
  created_by int references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists purchase_items (
  id serial primary key,
  purchase_order_id int not null references purchase_orders(id) on delete cascade,
  inventory_item_id int not null references inventory_items(id) on delete restrict,
  qty numeric(12,3) not null default 0,
  received_qty numeric(12,3) not null default 0,
  unit_cost numeric(12,2) not null default 0
);

-- ---------------------------------------------------------------- service floor
create table if not exists reservations (
  id serial primary key,
  branch_id int not null references branches(id) on delete cascade,
  customer_id int references customers(id) on delete set null,
  name text not null,
  phone text not null,
  party_size int not null default 2,
  reserved_at timestamptz not null,
  duration_min int not null default 90,
  table_id int references dining_tables(id) on delete set null,
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'seated', 'completed', 'no_show', 'cancelled')),
  notes text,
  source text not null default 'web' check (source in ('web', 'phone', 'walk_in', 'app')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists reservations_slot_idx on reservations (branch_id, reserved_at);

-- ---------------------------------------------------------------- money
create table if not exists order_status_history (
  id bigserial primary key,
  order_id int not null references orders(id) on delete cascade,
  from_status text,
  to_status text not null,
  changed_by int references users(id) on delete set null,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists order_status_history_idx on order_status_history (order_id, created_at);

create table if not exists payments (
  id serial primary key,
  order_id int not null references orders(id) on delete cascade,
  method text not null check (method in ('cash', 'card', 'wallet', 'online', 'loyalty')),
  amount numeric(12,2) not null,
  status text not null default 'captured' check (status in ('pending', 'captured', 'failed', 'refunded')),
  reference text,
  provider text,
  created_by int references users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists payments_order_idx on payments (order_id);

create table if not exists refunds (
  id serial primary key,
  payment_id int references payments(id) on delete set null,
  order_id int references orders(id) on delete set null,
  amount numeric(12,2) not null,
  reason text,
  status text not null default 'done' check (status in ('pending', 'done', 'rejected')),
  created_by int references users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists expenses (
  id serial primary key,
  branch_id int references branches(id) on delete cascade,
  category text not null,
  amount numeric(12,2) not null,
  note text,
  spent_at date not null default current_date,
  created_by int references users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists financial_transactions (
  id serial primary key,
  branch_id int references branches(id) on delete cascade,
  kind text not null check (kind in ('sale', 'refund', 'expense', 'purchase', 'payroll', 'adjustment')),
  ref_type text,
  ref_id int,
  amount numeric(12,2) not null,
  direction text not null check (direction in ('in', 'out')),
  description text,
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists fin_tx_idx on financial_transactions (branch_id, occurred_at);

-- ---------------------------------------------------------------- delivery
create table if not exists drivers (
  id serial primary key,
  branch_id int references branches(id) on delete cascade,
  name text not null,
  phone text not null,
  vehicle text,
  status text not null default 'offline' check (status in ('offline', 'available', 'on_delivery')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists delivery_zones (
  id serial primary key,
  branch_id int references branches(id) on delete cascade,
  name text not null,
  fee numeric(10,2) not null default 0,
  min_order numeric(10,2) not null default 0,
  eta_min int,
  active boolean not null default true
);

create table if not exists deliveries (
  id serial primary key,
  order_id int not null references orders(id) on delete cascade,
  driver_id int references drivers(id) on delete set null,
  zone_id int references delivery_zones(id) on delete set null,
  address_id int references addresses(id) on delete set null,
  status text not null default 'pending' check (status in ('pending', 'assigned', 'picked_up', 'delivered', 'failed')),
  fee numeric(10,2) not null default 0,
  assigned_at timestamptz,
  picked_up_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists deliveries_order_idx on deliveries (order_id);

-- ---------------------------------------------------------------- growth
create table if not exists coupons (
  id serial primary key,
  org_id int references orgs(id) on delete cascade,
  code text not null unique,
  kind text not null default 'percent' check (kind in ('percent', 'fixed', 'free_delivery')),
  value numeric(10,2) not null default 0,
  min_order numeric(10,2) not null default 0,
  max_uses int,
  used_count int not null default 0,
  starts_at timestamptz,
  ends_at timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists campaigns (
  id serial primary key,
  org_id int references orgs(id) on delete cascade,
  name text not null,
  channel text not null default 'whatsapp' check (channel in ('whatsapp', 'sms', 'email', 'push', 'in_app')),
  audience text,
  message text,
  scheduled_at timestamptz,
  sent_at timestamptz,
  status text not null default 'draft' check (status in ('draft', 'scheduled', 'sent', 'cancelled')),
  created_at timestamptz not null default now()
);

create table if not exists loyalty_accounts (
  id serial primary key,
  customer_id int not null unique references customers(id) on delete cascade,
  points int not null default 0,
  tier text not null default 'bronze' check (tier in ('bronze', 'silver', 'gold', 'platinum')),
  joined_at timestamptz not null default now()
);

create table if not exists loyalty_transactions (
  id serial primary key,
  account_id int not null references loyalty_accounts(id) on delete cascade,
  delta int not null,
  reason text,
  order_id int references orders(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists reviews (
  id serial primary key,
  branch_id int references branches(id) on delete cascade,
  order_id int references orders(id) on delete set null,
  customer_id int references customers(id) on delete set null,
  rating int not null check (rating between 1 and 5),
  comment text,
  published boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- platform
create table if not exists notifications (
  id serial primary key,
  user_id int references users(id) on delete cascade,
  customer_id int references customers(id) on delete cascade,
  kind text not null default 'info',
  title text not null,
  body text,
  channel text not null default 'in_app' check (channel in ('in_app', 'sms', 'email', 'push', 'whatsapp')),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on notifications (user_id, read_at);

create table if not exists support_tickets (
  id serial primary key,
  customer_id int references customers(id) on delete set null,
  order_id int references orders(id) on delete set null,
  subject text not null,
  status text not null default 'open' check (status in ('open', 'pending', 'resolved', 'closed')),
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high', 'urgent')),
  assigned_to int references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists ticket_messages (
  id serial primary key,
  ticket_id int not null references support_tickets(id) on delete cascade,
  author_kind text not null default 'customer' check (author_kind in ('customer', 'staff')),
  author_id int,
  body text not null,
  created_at timestamptz not null default now()
);

create table if not exists audit_logs (
  id bigserial primary key,
  org_id int references orgs(id) on delete set null,
  actor_user_id int references users(id) on delete set null,
  actor_kind text not null default 'user' check (actor_kind in ('user', 'customer', 'system')),
  action text not null,
  entity text,
  entity_id text,
  ip text,
  user_agent text,
  meta jsonb,
  created_at timestamptz not null default now()
);
create index if not exists audit_logs_idx on audit_logs (created_at desc);
create index if not exists audit_logs_entity_idx on audit_logs (entity, entity_id);

create table if not exists system_settings (
  id serial primary key,
  org_id int references orgs(id) on delete cascade,
  branch_id int references branches(id) on delete cascade,
  key text not null,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  unique (org_id, branch_id, key)
);

-- ---------------------------------------------------------------- v1 columns
-- Bring the live POS tables into the tenancy and delivery model.
alter table orders add column if not exists branch_id int references branches(id) on delete set null;
alter table orders add column if not exists customer_id int references customers(id) on delete set null;
alter table orders add column if not exists notes text;
alter table orders add column if not exists scheduled_for timestamptz;
alter table orders add column if not exists delivery_address text;
alter table orders add column if not exists delivery_fee numeric(10,2) not null default 0;
alter table orders add column if not exists coupon_id int references coupons(id) on delete set null;
alter table orders add column if not exists deleted_at timestamptz;
alter table menu_items add column if not exists sku text;
alter table menu_items add column if not exists cost numeric(10,2) not null default 0;
alter table menu_items add column if not exists image_url text;
alter table menu_items add column if not exists prep_minutes int not null default 15;
alter table menu_items add column if not exists deleted_at timestamptz;
alter table staff add column if not exists user_id int references users(id) on delete set null;
alter table dining_tables add column if not exists branch_id int references branches(id) on delete set null;
alter table categories add column if not exists org_id int references orgs(id) on delete set null;

-- ---------------------------------------------------------------- triggers
do $$
declare t text;
begin
  foreach t in array array['orgs','branches','users','employees','customers','inventory_items','purchase_orders','reservations','support_tickets']
  loop
    execute format('drop trigger if exists %I_updated on %I', t, t);
    execute format('create trigger %I_updated before update on %I for each row execute function set_updated_at()', t, t);
  end loop;
end $$;

-- ---------------------------------------------------------------- seed
insert into orgs (name, slug)
select 'مطعم الطاولة', 'tawla'
where not exists (select 1 from orgs);

insert into branches (org_id, name, code, city, address, tax_rate, service_rate)
select o.id, 'الفرع الرئيسي', 'MAIN', 'القاهرة', 'القاهرة الجديدة', 14, 12
from orgs o
where o.slug = 'tawla'
  and not exists (select 1 from branches b where b.org_id = o.id);

insert into permissions (key, description) values
  ('orders.read', 'View orders'),
  ('orders.write', 'Create and update orders'),
  ('orders.refund', 'Refund an order'),
  ('menu.read', 'View menu'),
  ('menu.write', 'Edit menu and prices'),
  ('stock.read', 'View stock'),
  ('stock.write', 'Adjust stock and receive purchases'),
  ('reports.read', 'View reports'),
  ('staff.read', 'View staff'),
  ('staff.write', 'Manage staff'),
  ('finance.read', 'View finance'),
  ('finance.write', 'Record expenses and refunds'),
  ('settings.write', 'Change restaurant settings'),
  ('admin.all', 'Full access')
on conflict (key) do nothing;

insert into roles (org_id, key, name, is_system)
select o.id, r.key, r.name, true
from orgs o
cross join (values
  ('owner', 'المالك'),
  ('manager', 'مدير'),
  ('cashier', 'كاشير'),
  ('waiter', 'ويتر'),
  ('kitchen', 'مطبخ'),
  ('accountant', 'محاسب'),
  ('driver', 'دليفري')
) as r(key, name)
where o.slug = 'tawla'
on conflict (org_id, key) do nothing;

-- v1 staff rows become users so the existing PIN login keeps its data.
insert into users (org_id, branch_id, name, role, pin_hash, status)
select o.id, b.id, s.name, s.role, s.pin, case when s.active then 'active' else 'suspended' end
from staff s
join orgs o on o.slug = 'tawla'
left join branches b on b.org_id = o.id
where not exists (select 1 from users u where u.name = s.name and u.org_id = o.id);

update staff s set user_id = u.id
from users u
join orgs o on o.id = u.org_id and o.slug = 'tawla'
where s.user_id is null and s.name = u.name;

-- every v1 order belongs to the main branch
update orders set branch_id = (select id from branches order by id limit 1) where branch_id is null;

-- ---------------------------------------------------------------- auth hardening
create table if not exists login_attempts (
  id bigserial primary key,
  ip text,
  ok boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists login_attempts_idx on login_attempts (ip, created_at desc);

alter table staff add column if not exists pin_hash text;
alter table staff add column if not exists last_login_at timestamptz;
alter table staff alter column pin drop not null;

alter table orders add column if not exists source text not null default 'pos';
alter table orders add column if not exists source_ip text;
