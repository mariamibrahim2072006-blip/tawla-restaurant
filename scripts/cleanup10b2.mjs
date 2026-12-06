import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
const moves = await sql("select ingredient_id, delta from stock_movements where order_id = 110", []);
for (const m of moves) await sql("update branch_stock set qty = qty + $1 where branch_id = 1 and ingredient_id = $2", [Math.abs(Number(m.delta)), m.ingredient_id]);
const je = await sql("select id from journal_entries where ref_type = 'order' and ref_id = 110", []);
for (const e of je) { await sql("delete from journal_lines where entry_id = $1", [e.id]); await sql("delete from journal_entries where id = $1", [e.id]); }
await sql("delete from payments where order_id = 110", []);
await sql("delete from stock_movements where order_id = 110", []);
await sql("delete from order_status_history where order_id = 110", []);
await sql("delete from order_items where order_id = 110", []);
await sql("delete from deliveries where order_id = 110", []);
await sql("delete from orders where id = 110", []);
await sql("delete from staff where id = 9", []);
await sql("delete from drivers where id = 2", []);
const left = await sql("select (select count(*) from orders)::int o, (select count(*) from deliveries)::int d, (select count(*) from drivers)::int dr, (select count(*) from staff)::int s", []);
console.log('cleaned', JSON.stringify(left[0]));
