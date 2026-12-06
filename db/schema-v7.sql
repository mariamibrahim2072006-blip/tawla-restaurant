-- Phase 7 slice E — stock per branch.
-- ingredients.qty stays the org total (sum over branches); branch_stock holds
-- what each branch has. Transfers now move quantity between branches instead of
-- taking it out of one pool and putting it back.
-- Idempotent.

create table if not exists branch_stock (
  branch_id int not null references branches(id) on delete cascade,
  ingredient_id int not null references ingredients(id) on delete cascade,
  qty numeric(12,3) not null default 0,
  updated_at timestamptz not null default now(),
  primary key (branch_id, ingredient_id)
);
create index if not exists branch_stock_ingredient_idx on branch_stock (ingredient_id);

-- Opening balances: everything on hand today sits in the first branch.
insert into branch_stock (branch_id, ingredient_id, qty)
select (select id from branches order by id limit 1), i.id, i.qty
from ingredients i
where not exists (select 1 from branch_stock bs where bs.ingredient_id = i.id);

-- Opening batch layers for stock that predates purchasing, so the batch-valued
-- total agrees with the stock value. received_at is backdated so FIFO draws it
-- first; expires_on stays null. Re-running inserts nothing because the gap is
-- closed once the layer exists.
insert into inventory_batches (ingredient_id, batch_no, qty, remaining, unit_cost, received_at, expires_on)
select i.id, 'OPENING',
       i.qty - coalesce((select sum(b.remaining) from inventory_batches b where b.ingredient_id = i.id), 0),
       i.qty - coalesce((select sum(b.remaining) from inventory_batches b where b.ingredient_id = i.id), 0),
       i.cost_per_unit, now() - interval '30 days', null
from ingredients i
where i.qty - coalesce((select sum(b.remaining) from inventory_batches b where b.ingredient_id = i.id), 0) > 0;

-- item kind (raw material, ingredient, finished product, packaging, beverage, supply)
alter table ingredients add column if not exists kind text not null default 'raw';
