-- Phase 10 slice H (part 2): banners, campaign links, storefront content and SEO

create table if not exists banners (
  id serial primary key,
  title text not null,
  subtitle text,
  image_url text,
  link_url text,
  position text not null default 'top' check (position in ('top', 'menu', 'footer')),
  active boolean not null default true,
  starts_at timestamptz,
  ends_at timestamptz,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists banners_active_idx on banners (active) where deleted_at is null;

alter table campaigns add column if not exists coupon_id int references coupons(id) on delete set null;
alter table campaigns add column if not exists promotion_id int references promotions(id) on delete set null;
alter table campaigns add column if not exists scheduled_for timestamptz;
