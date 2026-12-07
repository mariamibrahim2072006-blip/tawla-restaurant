-- Phase 10 section 16 (CRM): campaigns — audience, message, and a per-recipient send log.
alter table campaigns add column if not exists audience_key text;
alter table campaigns add column if not exists recipients int not null default 0;
alter table campaigns add column if not exists created_by int;
alter table campaigns add column if not exists note text;

create table if not exists campaign_sends (
  id serial primary key,
  campaign_id int not null references campaigns(id) on delete cascade,
  customer_id int,
  channel text not null,
  destination text,
  status text not null default 'queued',
  error text,
  created_at timestamptz not null default now()
);
create index if not exists campaign_sends_campaign_idx on campaign_sends (campaign_id, status);
create index if not exists campaigns_created_idx on campaigns (created_at desc);

-- "queued" is the honest state for a campaign whose recipients are prepared and logged but
-- which has not been delivered (no email/SMS provider is connected).
alter table campaigns drop constraint if exists campaigns_status_check;
alter table campaigns add constraint campaigns_status_check
  check (status in ('draft', 'scheduled', 'queued', 'sent', 'cancelled'));
