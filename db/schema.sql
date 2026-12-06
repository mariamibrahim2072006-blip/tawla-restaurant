-- TAWLA restaurant management schema
create table if not exists staff (
  id serial primary key,
  name text not null,
  role text not null default 'cashier',
  pin text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists settings (
  key text primary key,
  value text
);

create table if not exists categories (
  id serial primary key,
  name text not null,
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists menu_items (
  id serial primary key,
  category_id int references categories(id) on delete set null,
  name text not null,
  description text,
  price numeric(10,2) not null default 0,
  active boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists ingredients (
  id serial primary key,
  name text not null,
  unit text not null default 'كجم',
  qty numeric(12,3) not null default 0,
  low_threshold numeric(12,3) not null default 0,
  cost_per_unit numeric(10,2) not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists recipes (
  item_id int not null references menu_items(id) on delete cascade,
  ingredient_id int not null references ingredients(id) on delete cascade,
  qty numeric(12,3) not null default 0,
  primary key (item_id, ingredient_id)
);

create table if not exists dining_tables (
  id serial primary key,
  label text not null,
  zone text not null default 'الصالة',
  seats int not null default 4,
  status text not null default 'free'
);

create table if not exists orders (
  id serial primary key,
  code text,
  type text not null default 'dine_in',
  table_id int references dining_tables(id) on delete set null,
  status text not null default 'open',
  subtotal numeric(10,2) not null default 0,
  discount numeric(10,2) not null default 0,
  service numeric(10,2) not null default 0,
  tax numeric(10,2) not null default 0,
  total numeric(10,2) not null default 0,
  payment_method text,
  paid_at timestamptz,
  customer_name text,
  customer_phone text,
  notes text,
  staff_id int references staff(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists order_items (
  id serial primary key,
  order_id int not null references orders(id) on delete cascade,
  item_id int references menu_items(id) on delete set null,
  name text not null,
  price numeric(10,2) not null default 0,
  qty int not null default 1,
  notes text,
  status text not null default 'new'
);

create table if not exists stock_movements (
  id serial primary key,
  ingredient_id int not null references ingredients(id) on delete cascade,
  delta numeric(12,3) not null,
  reason text not null default 'adjust',
  order_id int references orders(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists orders_paid_at_idx on orders (paid_at);
create index if not exists orders_status_idx on orders (status);
create index if not exists order_items_order_idx on order_items (order_id);
create index if not exists stock_movements_created_idx on stock_movements (created_at desc);
