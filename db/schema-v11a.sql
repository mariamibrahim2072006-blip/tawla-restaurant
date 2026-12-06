-- Phase 10 section 16 (CRM): the customer table is the master record, orders are the history.
-- Metrics are derived from paid orders by phone, so nothing is duplicated or drifts.
create unique index if not exists customers_phone_key on customers (phone) where deleted_at is null;
create index if not exists customers_created_idx on customers (created_at);
create index if not exists orders_customer_phone_idx on orders (customer_phone);
