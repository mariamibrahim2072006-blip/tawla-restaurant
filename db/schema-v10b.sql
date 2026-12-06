-- Phase 10 slice B: a driver signs in and sees only their own deliveries.
alter table drivers add column if not exists user_id integer references users(id);
create index if not exists drivers_user_idx on drivers (user_id);
