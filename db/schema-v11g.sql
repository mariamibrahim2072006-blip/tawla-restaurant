-- Phase 10 slice H: promotions engine and combos (section 18)

create table if not exists promotions (
  id serial primary key,
  name text not null,
  kind text not null check (kind in ('percent', 'fixed', 'bogo', 'free_delivery')),
  scope text not null default 'order' check (scope in ('order', 'item', 'category')),
  target_item_id int references menu_items(id) on delete cascade,
  target_category_id int references categories(id) on delete cascade,
  value numeric(10,2) not null default 0,
  buy_qty int not null default 0,
  get_qty int not null default 0,
  min_order numeric(10,2) not null default 0,
  days int[],
  start_time time,
  end_time time,
  starts_at timestamptz,
  ends_at timestamptz,
  active boolean not null default true,
  priority int not null default 0,
  stackable boolean not null default false,
  note text,
  created_by int,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists promotions_active_idx on promotions (active) where deleted_at is null;

create table if not exists promotion_uses (
  id serial primary key,
  promotion_id int not null references promotions(id) on delete cascade,
  order_id int references orders(id) on delete set null,
  amount numeric(10,2) not null default 0,
  created_at timestamptz not null default now()
);

-- A combo is a menu item made of other items: it is sold at its own price and
-- takes its components out of stock.
create table if not exists combo_items (
  id serial primary key,
  menu_item_id int not null references menu_items(id) on delete cascade,
  component_item_id int not null references menu_items(id) on delete cascade,
  qty numeric(10,3) not null default 1,
  unique (menu_item_id, component_item_id)
);

alter table orders add column if not exists promotion_id int;
alter table orders add column if not exists promotion_discount numeric(10,2) not null default 0;
alter table order_items add column if not exists is_combo boolean not null default false;
alter table menu_items add column if not exists is_combo boolean not null default false;
