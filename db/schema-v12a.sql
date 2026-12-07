-- Phase 11 (section 20): stored automated business summaries.
create table if not exists business_summaries (
  id serial primary key,
  day date not null unique,
  text text not null,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
