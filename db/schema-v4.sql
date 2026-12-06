-- Phase 7 — point purchasing, batches and waste at the stock table the app
-- actually uses (ingredients), instead of the empty inventory_items table.
-- Idempotent.

alter table purchase_items drop constraint if exists purchase_items_inventory_item_id_fkey;
alter table purchase_items rename column inventory_item_id to ingredient_id;
alter table purchase_items drop constraint if exists purchase_items_ingredient_id_fkey;
alter table purchase_items add constraint purchase_items_ingredient_id_fkey
  foreign key (ingredient_id) references ingredients(id) on delete restrict;

alter table inventory_batches drop constraint if exists inventory_batches_item_id_fkey;
alter table inventory_batches rename column item_id to ingredient_id;
alter table inventory_batches drop constraint if exists inventory_batches_ingredient_id_fkey;
alter table inventory_batches add constraint inventory_batches_ingredient_id_fkey
  foreign key (ingredient_id) references ingredients(id) on delete cascade;

alter table waste_logs drop constraint if exists waste_logs_inventory_item_id_fkey;
alter table waste_logs rename column inventory_item_id to ingredient_id;
alter table waste_logs drop constraint if exists waste_logs_ingredient_id_fkey;
alter table waste_logs add constraint waste_logs_ingredient_id_fkey
  foreign key (ingredient_id) references ingredients(id) on delete cascade;
