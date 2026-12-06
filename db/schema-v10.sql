-- Phase 10 slice A: delivery management (section 15).

alter table deliveries add column if not exists estimated_at timestamptz;
alter table deliveries add column if not exists failed_reason text;
alter table deliveries add column if not exists proof_note text;
alter table deliveries add column if not exists updated_at timestamptz not null default now();
create index if not exists deliveries_status_idx on deliveries (status, created_at desc);
create index if not exists deliveries_driver_idx on deliveries (driver_id, created_at desc);

alter table delivery_zones add column if not exists fee_per_km numeric(10,2) not null default 0;
alter table delivery_zones add column if not exists free_over numeric(12,2);

insert into delivery_zones (branch_id, name, fee, min_order, eta_min, active, fee_per_km)
select (select id from branches order by id limit 1), v.name, v.fee, v.min_order, v.eta, true, v.per_km
from (values ('الدقي والعجوزة', 20, 100, 35, 0),
             ('المهندسين', 30, 150, 45, 0),
             ('وسط البلد', 45, 200, 60, 4)) as v(name, fee, min_order, eta, per_km)
where not exists (select 1 from delivery_zones);
