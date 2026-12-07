-- Phase 11 (section 23): platform layer - plans, subscriptions, feature flags,
-- role permission overrides, API events and system snapshots.
create table if not exists plans (
  id serial primary key,
  key text not null unique,
  name text not null,
  price_monthly numeric(10,2) not null default 0,
  max_branches int not null default 1,
  max_users int not null default 5,
  features jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists subscriptions (
  id serial primary key,
  org_id int not null references orgs(id) on delete cascade,
  plan_id int references plans(id) on delete set null,
  status text not null default 'active' check (status in ('trialing', 'active', 'past_due', 'suspended', 'cancelled')),
  started_at date not null default current_date,
  renews_at date,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists subscriptions_org_idx on subscriptions (org_id, created_at desc);

create table if not exists feature_flags (
  key text primary key,
  enabled boolean not null default true,
  description text,
  updated_at timestamptz not null default now()
);

create table if not exists role_permission_overrides (
  role text not null,
  permission text not null,
  allowed boolean not null default true,
  primary key (role, permission)
);

create table if not exists api_events (
  id bigserial primary key,
  path text not null,
  method text not null,
  status int not null,
  ms int not null,
  created_at timestamptz not null default now()
);
create index if not exists api_events_created_idx on api_events (created_at desc);

create table if not exists system_snapshots (
  id serial primary key,
  kind text not null default 'backup',
  taken_at timestamptz not null default now(),
  note text,
  payload jsonb not null default '{}'::jsonb
);

insert into plans (key, name, price_monthly, max_branches, max_users, features)
values ('basic', 'الأساسية', 0, 1, 5, '{"ai": false, "multi_branch": false}'::jsonb),
       ('pro', 'الاحترافية', 499, 3, 20, '{"ai": true, "multi_branch": true}'::jsonb),
       ('enterprise', 'المؤسسات', 999, 20, 100, '{"ai": true, "multi_branch": true, "priority_support": true}'::jsonb)
on conflict (key) do nothing;

insert into feature_flags (key, enabled, description) values
  ('storefront.ordering', true, 'السماح للعملاء بالطلب من الموقع'),
  ('storefront.reservations', true, 'السماح بحجز الطاولات من الموقع'),
  ('ai.insights', true, 'شاشة ذكاء الأعمال والتوقعات'),
  ('multi_branch', true, 'إدارة أكثر من فرع')
on conflict (key) do nothing;

insert into subscriptions (org_id, plan_id, status, renews_at)
select o.id, (select id from plans where key = 'pro'), 'active', current_date + 30
from orgs o
where not exists (select 1 from subscriptions s where s.org_id = o.id);
