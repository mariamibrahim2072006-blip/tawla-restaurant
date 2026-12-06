import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
const log = (...a) => console.log(...a);

// 1. put the ingredients back the test orders consumed
const moves = await sql("select ingredient_id, delta from stock_movements where order_id in (108,109)", []);
for (const m of moves) {
  await sql("update branch_stock set qty = qty + $1 where branch_id = 1 and ingredient_id = $2", [Math.abs(Number(m.delta)), m.ingredient_id]);
}
log('restored stock for', moves.length, 'movements');

// 2. the sale journal entry and its lines
const je = await sql("select id from journal_entries where ref_type = 'order' and ref_id in (108,109)", []);
for (const e of je) {
  await sql("delete from journal_lines where entry_id = $1", [e.id]);
  await sql("delete from journal_entries where id = $1", [e.id]);
}
log('deleted journal entries', je.map(e => e.id).join(','));

// 3. order-side rows
await sql("delete from payments where order_id in (108,109)", []);
await sql("delete from stock_movements where order_id in (108,109)", []);
await sql("delete from order_status_history where order_id in (108,109)", []);
await sql("delete from order_items where order_id in (108,109)", []);
await sql("delete from deliveries where order_id in (108,109)", []);
await sql("delete from orders where id in (108,109)", []);
log('deleted orders 108,109');

// 4. the test driver login and driver record
await sql("delete from staff where id = 8", []);
await sql("delete from drivers where id = 1", []);
log('deleted staff 8 and driver 1');

const left = await sql("select (select count(*) from orders)::int o, (select count(*) from deliveries)::int d, (select count(*) from drivers)::int dr, (select count(*) from staff)::int s, (select count(*) from delivery_zones)::int z", []);
log('remaining', JSON.stringify(left[0]));
