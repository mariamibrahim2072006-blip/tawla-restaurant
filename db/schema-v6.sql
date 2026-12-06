-- Phase 7 slice D — stock transfers between branches, batch layers for FIFO
-- valuation, maximum stock levels and an audit trail over the movement log.
-- Idempotent.

-- maximum level per ingredient (s11-13)
alter table ingredients add column if not exists max_qty numeric(12,3);

-- every batch keeps how much of it is still on hand, so a sale can draw the
-- oldest layer first (s11-16, s11-17)
alter table inventory_batches add column if not exists remaining numeric(12,3);
update inventory_batches set remaining = qty where remaining is null;

-- stock transfers between branches (s11-10)
create table if not exists stock_transfers (
  id serial primary key,
  code text not null unique,
  from_branch_id int not null references branches(id) on delete restrict,
  to_branch_id int not null references branches(id) on delete restrict,
  status text not null default 'in_transit' check (status in ('in_transit', 'received', 'cancelled')),
  note text,
  created_by int references users(id) on delete set null,
  created_at timestamptz not null default now(),
  received_at timestamptz,
  received_by int references users(id) on delete set null
);
create index if not exists stock_transfers_status_idx on stock_transfers (status, created_at desc);

create table if not exists stock_transfer_items (
  id serial primary key,
  transfer_id int not null references stock_transfers(id) on delete cascade,
  ingredient_id int not null references ingredients(id) on delete restrict,
  qty numeric(12,3) not null default 0
);

-- a second branch, so a transfer has somewhere to go. Only inserted when the
-- restaurant has a single branch.
insert into branches (org_id, name, code)
select (select id from orgs order by id limit 1), 'فرع المهندسين', 'MOHANDESIN'
where (select count(*) from branches) = 1
  and not exists (select 1 from branches where code = 'MOHANDESIN');

-- recipe versions (s11-28): a snapshot of the dish's lines on every save
create table if not exists recipe_versions (
  id serial primary key,
  item_id int not null references menu_items(id) on delete cascade,
  version int not null,
  lines jsonb not null default '[]'::jsonb,
  cost numeric(12,2) not null default 0,
  created_by int references users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (item_id, version)
);
