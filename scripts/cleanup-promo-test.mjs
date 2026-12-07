import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
for (const id of [119, 120, 121]) {
  const moves = await sql("select ingredient_id, delta from stock_movements where order_id = $1", [id]);
  for (const m of moves) await sql("update branch_stock set qty = qty + $1 where branch_id = 1 and ingredient_id = $2", [Math.abs(Number(m.delta)), m.ingredient_id]);
  const je = await sql("select id from journal_entries where ref_type = 'order' and ref_id = $1", [id]);
  for (const e of je) { await sql("delete from journal_lines where entry_id = $1", [e.id]); await sql("delete from journal_entries where id = $1", [e.id]); }
  await sql("delete from promotion_uses where order_id = $1", [id]);
  await sql("delete from payments where order_id = $1", [id]);
  await sql("delete from financial_transactions where ref_type = 'order' and ref_id = $1", [id]);
  await sql("delete from stock_movements where order_id = $1", [id]);
  await sql("delete from order_status_history where order_id = $1", [id]);
  await sql("delete from order_items where order_id = $1", [id]);
  await sql("delete from orders where id = $1", [id]);
  console.log('removed', id, 'moves', moves.length, 'journal', je.length);
}
await sql("delete from promotion_uses", []);
await sql("delete from promotions", []);
await sql("delete from combo_items where menu_item_id = 24", []);
await sql("delete from menu_items where id = 24", []);
await sql("delete from customers where phone = '01055556666'", []);
const tb = await sql("select round(sum(debit),2) d, round(sum(credit),2) c from journal_lines", []);
const left = await sql(`select (select count(*) from orders where status not in ('paid','cancelled'))::int live,
 (select count(*) from promotions)::int promos, (select count(*) from menu_items where is_combo)::int combos,
 (select count(*) from customers)::int customers`, []);
console.log('trial', JSON.stringify(tb[0]), JSON.stringify(left[0]));
