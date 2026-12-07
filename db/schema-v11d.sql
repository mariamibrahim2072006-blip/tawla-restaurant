-- Phase 10 slice G: loyalty, reward tiers, coupons, gift cards (section 17)

create table if not exists loyalty_tiers (
  key text primary key,
  name_ar text not null,
  min_points int not null default 0,
  earn_per_egp numeric(6,3) not null default 1,
  redeem_rate numeric(6,4) not null default 0.05,
  benefits text,
  sort int not null default 0
);

insert into loyalty_tiers (key, name_ar, min_points, earn_per_egp, redeem_rate, benefits, sort) values
  ('bronze',   'برونزي',   0,    1,    0.05, 'نقطة لكل جنيه، وإشعار بعروض الأعضاء', 1),
  ('silver',   'فضي',      500,  1.25, 0.06, 'نقاط أسرع ٢٥٪، وهدية عيد ميلاد', 2),
  ('gold',     'ذهبي',     2000, 1.5,  0.07, 'نقاط أسرع ٥٠٪، أولوية في الطلبات، وهدية عيد ميلاد', 3),
  ('platinum', 'بلاتيني',  5000, 2,    0.08, 'نقاط مضاعفة، أولوية في الطلبات، وهدية عيد ميلاد', 4)
on conflict (key) do nothing;

alter table loyalty_accounts add column if not exists lifetime_points int not null default 0;
alter table loyalty_accounts add column if not exists referral_code text;
alter table loyalty_accounts add column if not exists referred_by int;
alter table loyalty_accounts add column if not exists birthday_year int;
alter table loyalty_accounts add column if not exists updated_at timestamptz not null default now();
create unique index if not exists loyalty_accounts_referral_code_idx
  on loyalty_accounts (referral_code) where referral_code is not null;

alter table loyalty_transactions add column if not exists kind text not null default 'earn';
alter table loyalty_transactions add column if not exists note text;
alter table loyalty_transactions add column if not exists expires_at timestamptz;
alter table loyalty_transactions add column if not exists created_by int;
alter table loyalty_transactions add column if not exists balance_after int;

alter table coupons add column if not exists per_customer int not null default 1;
alter table coupons add column if not exists source text;
alter table coupons add column if not exists description text;
alter table coupons add column if not exists created_by int;
alter table coupons add column if not exists deleted_at timestamptz;

create table if not exists coupon_redemptions (
  id serial primary key,
  coupon_id int not null references coupons(id) on delete cascade,
  order_id int references orders(id) on delete set null,
  customer_id int references customers(id) on delete set null,
  customer_phone text,
  amount numeric(10,2) not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists coupon_redemptions_coupon_idx on coupon_redemptions (coupon_id);
create index if not exists coupon_redemptions_phone_idx on coupon_redemptions (customer_phone);

create table if not exists gift_cards (
  id serial primary key,
  code text not null unique,
  initial_amount numeric(10,2) not null,
  balance numeric(10,2) not null,
  status text not null default 'active' check (status in ('active', 'used', 'void')),
  customer_id int references customers(id) on delete set null,
  note text,
  expires_at timestamptz,
  created_by int,
  created_at timestamptz not null default now()
);

create table if not exists gift_card_transactions (
  id serial primary key,
  gift_card_id int not null references gift_cards(id) on delete cascade,
  order_id int references orders(id) on delete set null,
  amount numeric(10,2) not null,
  created_by int,
  created_at timestamptz not null default now()
);

alter table orders add column if not exists points_redeemed int not null default 0;
alter table orders add column if not exists points_discount numeric(10,2) not null default 0;
alter table orders add column if not exists gift_card_id int;
alter table orders add column if not exists gift_card_amount numeric(10,2) not null default 0;
alter table orders add column if not exists points_earned int not null default 0;
