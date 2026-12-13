-- Phase 3 (section 3) — the public restaurant website.
-- Menu detail the storefront needs (dietary tags, allergens, ingredients,
-- nutrition, featured/best-seller/seasonal/chef picks, sold out) plus the
-- content tables behind the story, chefs, gallery, journal and contact form.
-- Every statement is additive and safe to re-run.

alter table menu_items add column if not exists dietary_tags text[] not null default '{}';
alter table menu_items add column if not exists ingredients text;
alter table menu_items add column if not exists calories int;
alter table menu_items add column if not exists protein numeric(6,2);
alter table menu_items add column if not exists carbs numeric(6,2);
alter table menu_items add column if not exists fat numeric(6,2);
alter table menu_items add column if not exists is_featured boolean not null default false;
alter table menu_items add column if not exists is_seasonal boolean not null default false;
alter table menu_items add column if not exists chef_pick boolean not null default false;
alter table menu_items add column if not exists sold_out boolean not null default false;

-- A storefront line keeps the size and the add-ons the customer chose, and the
-- unit price that was actually charged for them.
alter table order_items add column if not exists options jsonb;
alter table order_items add column if not exists variant_name text;

create table if not exists site_chefs (
  id serial primary key,
  name text not null,
  role text,
  bio text,
  image_url text,
  sort int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists site_gallery (
  id serial primary key,
  title text,
  kind text not null default 'food',           -- food | interior | chef | video
  image_url text not null,
  caption text,
  sort int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists site_articles (
  id serial primary key,
  slug text unique not null,
  title text not null,
  kind text not null default 'story',          -- story | recipe | news
  excerpt text,
  body text,
  image_url text,
  published_at timestamptz not null default now(),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists site_messages (
  id serial primary key,
  name text not null,
  phone text,
  email text,
  subject text,
  body text not null,
  handled boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists newsletter_subscribers (
  id serial primary key,
  email text unique not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists site_articles_published_idx on site_articles (active, published_at desc);
create index if not exists site_gallery_kind_idx on site_gallery (active, kind, sort);
create index if not exists site_messages_open_idx on site_messages (handled, created_at desc);
