-- Phase 3 (section 4) — the customer portal.
-- Customer accounts ride on the existing customers row (it already carries
-- password_hash) plus a session table of its own, and the portal's own tables:
-- favourites, dish ratings, saved preferences and the notification feed that
-- already exists on `notifications`.
-- Additive and safe to re-run.

alter table customers add column if not exists preferences jsonb not null default '{}'::jsonb;
alter table customers add column if not exists avatar_url text;
alter table customers add column if not exists email_verified_at timestamptz;
alter table customers add column if not exists last_login_at timestamptz;

create table if not exists customer_sessions (
  id serial primary key,
  customer_id int not null references customers(id) on delete cascade,
  token_hash text not null,
  user_agent text,
  ip text,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  revoked_at timestamptz,
  expires_at timestamptz not null
);
create index if not exists customer_sessions_token_idx on customer_sessions (token_hash);
create index if not exists customer_sessions_customer_idx on customer_sessions (customer_id, revoked_at);

create table if not exists customer_favorites (
  customer_id int not null references customers(id) on delete cascade,
  item_id int not null references menu_items(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (customer_id, item_id)
);

create table if not exists dish_reviews (
  id serial primary key,
  customer_id int not null references customers(id) on delete cascade,
  item_id int not null references menu_items(id) on delete cascade,
  order_id int references orders(id) on delete set null,
  rating int not null check (rating between 1 and 5),
  comment text,
  created_at timestamptz not null default now()
);
create index if not exists dish_reviews_item_idx on dish_reviews (item_id, created_at desc);
create unique index if not exists dish_reviews_once_per_order on dish_reviews (customer_id, item_id, order_id);

create table if not exists delivery_reviews (
  id serial primary key,
  customer_id int not null references customers(id) on delete cascade,
  order_id int not null references orders(id) on delete cascade,
  rating int not null check (rating between 1 and 5),
  comment text,
  created_at timestamptz not null default now()
);
create unique index if not exists delivery_reviews_once on delivery_reviews (customer_id, order_id);

-- The portal's own counters: how many orders and reservations each customer has,
-- so the profile page does not have to count rows on every render.
create or replace view customer_stats as
  select c.id as customer_id,
    (select count(*) from orders o where o.customer_phone = c.phone and o.deleted_at is null)::int as orders_count,
    (select coalesce(sum(o.total), 0) from orders o where o.customer_phone = c.phone and o.status = 'paid') as spent_total,
    (select count(*) from reservations r where r.phone = c.phone)::int as reservations_count,
    (select max(o.created_at) from orders o where o.customer_phone = c.phone) as last_order_at
  from customers c;
