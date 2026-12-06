-- Phase 9 slice A — the accounting spine: chart of accounts, journal, expenses.
-- Idempotent.

create table if not exists accounts (
  code text primary key,
  name text not null,
  kind text not null check (kind in ('asset', 'liability', 'equity', 'revenue', 'expense')),
  parent_code text references accounts(code) on delete set null,
  is_cash boolean not null default false,
  is_contra boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

insert into accounts (code, name, kind, is_cash, is_contra) values
  ('1000', 'النقدية بالصندوق', 'asset', true, false),
  ('1010', 'البنك والمحافظ', 'asset', true, false),
  ('1100', 'العملاء (مستحق لنا)', 'asset', false, false),
  ('1200', 'المخزون', 'asset', false, false),
  ('2000', 'الموردون (مستحق علينا)', 'liability', false, false),
  ('2100', 'ضريبة القيمة المضافة', 'liability', false, false),
  ('2200', 'رواتب مستحقة', 'liability', false, false),
  ('3000', 'رأس المال', 'equity', false, false),
  ('3100', 'أرباح محتجزة', 'equity', false, false),
  ('4000', 'المبيعات', 'revenue', false, false),
  ('4100', 'الخدمة', 'revenue', false, false),
  ('4900', 'الخصومات', 'revenue', false, true),
  ('5000', 'تكلفة المبيعات', 'expense', false, false),
  ('6000', 'مصروفات تشغيلية', 'expense', false, false),
  ('6100', 'الرواتب والأجور', 'expense', false, false),
  ('6200', 'الإيجار', 'expense', false, false),
  ('6300', 'المرافق (كهرباء ومياه)', 'expense', false, false),
  ('6400', 'مستلزمات تشغيل', 'expense', false, false),
  ('6500', 'صيانة', 'expense', false, false),
  ('6600', 'تسويق وإعلان', 'expense', false, false),
  ('6700', 'مصروفات أخرى', 'expense', false, false)
on conflict (code) do nothing;

create table if not exists journal_entries (
  id serial primary key,
  code text,
  entry_date date not null,
  memo text,
  source text not null default 'manual' check (source in ('sale', 'purchase', 'payroll', 'expense', 'refund', 'payment', 'manual')),
  ref_type text,
  ref_id int,
  created_by int,
  created_at timestamptz not null default now()
);
create unique index if not exists journal_entries_ref_unique on journal_entries (source, ref_type, ref_id);
create index if not exists journal_entries_date_idx on journal_entries (entry_date);

create table if not exists journal_lines (
  id serial primary key,
  entry_id int not null references journal_entries(id) on delete cascade,
  account_code text not null references accounts(code),
  debit numeric not null default 0,
  credit numeric not null default 0,
  description text
);
create index if not exists journal_lines_entry_idx on journal_lines (entry_id);
create index if not exists journal_lines_account_idx on journal_lines (account_code);

create table if not exists expense_categories (
  id serial primary key,
  name text not null unique,
  account_code text references accounts(code) on delete set null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

insert into expense_categories (name, account_code) values
  ('إيجار', '6200'), ('كهرباء ومياه', '6300'), ('مستلزمات', '6400'),
  ('صيانة', '6500'), ('تسويق', '6600'), ('رواتب', '6100'), ('أخرى', '6700')
on conflict (name) do nothing;

-- Existing free-text expense categories become real categories on the default account.
insert into expense_categories (name, account_code)
select distinct e.category, '6700' from expenses e
where e.category is not null and e.category <> ''
on conflict (name) do nothing;

alter table expenses add column if not exists account_code text references accounts(code) on delete set null;
alter table expenses add column if not exists method text not null default 'cash';
alter table expenses add column if not exists supplier_id int references suppliers(id) on delete set null;
alter table expenses add column if not exists journal_entry_id int references journal_entries(id) on delete set null;
