-- Phase 10 slice C: driver earnings (section 15).
-- What a driver is paid for each delivered order. Zero means "not set yet", so the
-- earnings report shows the count of deliveries and a zero amount until she sets a rate.
alter table drivers add column if not exists pay_per_delivery numeric(10,2) not null default 0;
create index if not exists drivers_active_idx on drivers (active);
