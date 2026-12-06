-- Phase 6 — Kitchen display (KDS). Idempotent; safe to run more than once.
-- Adds the station mapping and the timestamps the kitchen board needs for
-- item-level status, preparation timers, aging indicators and metrics.

alter table categories add column if not exists station text;

alter table orders add column if not exists kitchen_priority smallint not null default 0;
alter table orders add column if not exists kitchen_started_at timestamptz;
alter table orders add column if not exists kitchen_ready_at timestamptz;
alter table orders add column if not exists kitchen_notes text;

alter table order_items add column if not exists station text;
alter table order_items add column if not exists started_at timestamptz;
alter table order_items add column if not exists ready_at timestamptz;

create index if not exists orders_kitchen_idx on orders (status, created_at);
create index if not exists order_items_order_idx on order_items (order_id);
create index if not exists order_items_station_idx on order_items (station, status);

-- Existing categories get a station from their Arabic names. New categories
-- are mapped by the manager from the menu screen; anything unmapped falls back
-- to the hot kitchen at read time.
update categories set station = case
    when name like '%مشوي%'  then 'grill'
    when name like '%برجر%'  then 'hot'
    when name like '%مقبل%'  then 'cold'
    when name like '%سلط%'   then 'cold'
    when name like '%مشروب%' then 'drinks'
    when name like '%عصير%'  then 'drinks'
    when name like '%حلو%'   then 'desserts'
    when name like '%مخبوز%' then 'bakery'
    else 'hot'
  end
where station is null;
