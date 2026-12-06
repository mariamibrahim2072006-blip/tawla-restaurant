import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
const ids = [97, 106];
for (const id of ids) {
  const moves = await sql("select ingredient_id, delta from stock_movements where order_id = $1", [id]);
  for (const m of moves) await sql("update branch_stock set qty = qty + $1 where branch_id = 1 and ingredient_id = $2", [Math.abs(Number(m.delta)), m.ingredient_id]);
  const je = await sql("select id from journal_entries where ref_type = 'order' and ref_id = $1", [id]);
  for (const e of je) { await sql("delete from journal_lines where entry_id = $1", [e.id]); await sql("delete from journal_entries where id = $1", [e.id]); }
  const pays = await sql("select count(*)::int n from payments where order_id = $1", [id]);
  await sql("delete from payments where order_id = $1", [id]);
  await sql("delete from stock_movements where order_id = $1", [id]);
  await sql("delete from order_status_history where order_id = $1", [id]);
  await sql("delete from order_items where order_id = $1", [id]);
  await sql("delete from deliveries where order_id = $1", [id]);
  await sql("delete from loyalty_transactions where order_id = $1", [id]);
  await sql("delete from reviews where order_id = $1", [id]);
  await sql("delete from support_tickets where order_id = $1", [id]);
  await sql("delete from orders where id = $1", [id]);
  console.log('removed order', id, 'moves', moves.length, 'journal', je.length, 'payments', pays[0].n);
}
const left = await sql("select status, count(*)::int n from orders group by 1 order by 1", []);
const live = await sql("select id, code, status from orders where status not in ('paid','cancelled')", []);
console.log('byStatus', JSON.stringify(left), 'live', JSON.stringify(live));
