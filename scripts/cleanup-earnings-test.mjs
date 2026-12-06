import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
const [o] = await sql("select id from orders where code = 'ORD-1111'", []);
if (o) {
  const id = o.id;
  const moves = await sql("select ingredient_id, delta from stock_movements where order_id = $1", [id]);
  for (const m of moves) await sql("update branch_stock set qty = qty + $1 where branch_id = 1 and ingredient_id = $2", [Math.abs(Number(m.delta)), m.ingredient_id]);
  const je = await sql("select id from journal_entries where ref_type = 'order' and ref_id = $1", [id]);
  for (const e of je) { await sql("delete from journal_lines where entry_id = $1", [e.id]); await sql("delete from journal_entries where id = $1", [e.id]); }
  for (const t of ['payments','stock_movements','order_status_history','order_items','deliveries','loyalty_transactions','reviews','support_tickets']) await sql(`delete from ${t} where order_id = $1`, [id]);
  await sql("delete from orders where id = $1", [id]);
  console.log('removed order', id, 'moves', moves.length, 'journal', je.length);
}
await sql("delete from staff where id = 10", []);
await sql("delete from drivers where id = 3", []);
const live = await sql("select count(*)::int n from orders where status not in ('paid','cancelled')", []);
const drv = await sql("select count(*)::int n from drivers", []);
console.log('live orders', live[0].n, 'drivers', drv[0].n);
