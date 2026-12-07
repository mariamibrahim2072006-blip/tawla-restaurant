-- Phase 11 (section 22): per-branch menu availability and pricing, and branch hours.
create table if not exists branch_menu_items (
  branch_id int not null references branches(id) on delete cascade,
  item_id int not null references menu_items(id) on delete cascade,
  available boolean not null default true,
  price_override numeric(10,2),
  updated_at timestamptz not null default now(),
  primary key (branch_id, item_id)
);

create table if not exists branch_hours (
  branch_id int not null references branches(id) on delete cascade,
  dow int not null check (dow between 0 and 6),
  opens time,
  closes time,
  closed boolean not null default false,
  primary key (branch_id, dow)
);
