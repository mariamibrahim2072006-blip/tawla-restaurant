-- Phase 9 slice B: daily closing, register reconciliation, refunds, payment tracking.

-- Cash differences get their own account so a short or over drawer is visible on the P&L
-- instead of being buried in "other expenses".
insert into accounts (code, name, kind, is_cash, is_contra)
values ('6800', 'فروق نقدية (زيادة/عجز)', 'expense', false, false)
on conflict (code) do nothing;

create table if not exists daily_closings (
  id serial primary key,
  branch_id integer references branches(id),
  business_date date not null,
  opening_float numeric(12,2) not null default 0,
  cash_sales numeric(12,2) not null default 0,
  card_sales numeric(12,2) not null default 0,
  wallet_sales numeric(12,2) not null default 0,
  cash_refunds numeric(12,2) not null default 0,
  cash_out numeric(12,2) not null default 0,
  expected_cash numeric(12,2) not null default 0,
  counted_cash numeric(12,2) not null default 0,
  difference numeric(12,2) not null default 0,
  orders_count integer not null default 0,
  notes text,
  closed_by integer references users(id),
  closed_at timestamptz not null default now(),
  journal_entry_id integer references journal_entries(id),
  unique (branch_id, business_date)
);
create index if not exists daily_closings_date_idx on daily_closings (business_date desc);

-- A refund is a payment reversal, so it needs to point at what it reverses.
alter table refunds add column if not exists method text;
alter table refunds add column if not exists journal_entry_id integer references journal_entries(id);
create index if not exists refunds_order_idx on refunds (order_id);
