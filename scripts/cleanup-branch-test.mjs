import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
for (const id of [122, 123]) {
  const moves = await sql("select ingredient_id, delta from stock_movements where order_id = $1", [id]);
  for (const m of moves) await sql("update branch_stock set qty = qty + $1 where branch_id = 1 and ingredient_id = $2", [Math.abs(Number(m.delta)), m.ingredient_id]);
  await sql("update ingredients i set qty = (select coalesce(sum(bs.qty),0) from branch_stock bs where bs.ingredient_id = i.id) where i.id = any($1::int[])", [moves.map((m) => m.ingredient_id)]);
  const je = await sql("select id from journal_entries where ref_type = 'order' and ref_id = $1", [id]);
  for (const e of je) { await sql("delete from journal_lines where entry_id = $1", [e.id]); await sql("delete from journal_entries where id = $1", [e.id]); }
  await sql("delete from promotion_uses where order_id = $1", [id]);
  await sql("delete from payments where order_id = $1", [id]);
  await sql("delete from financial_transactions where ref_type = 'order' and ref_id = $1", [id]);
  await sql("delete from stock_movements where order_id = $1", [id]);
  await sql("delete from order_status_history where order_id = $1", [id]);
  await sql("delete from order_items where order_id = $1", [id]);
  await sql("delete from orders where id = $1", [id]);
  console.log('removed order', id, 'stock moves', moves.length, 'journal entries', je.length);
}
await sql("update branches set tax_rate = 14.00 where id = 1");
await sql("delete from branch_menu_items where branch_id = 2 and item_id = 13");
await sql("delete from branch_hours where branch_id = 2");
const b = await sql("select id, name, tax_rate, service_rate from branches order by id");
const [tb] = await sql("select round(sum(debit),2) d, round(sum(credit),2) c from journal_lines");
const [left] = await sql(`select (select count(*) from orders where status = 'paid')::int paid,
  (select count(*) from branch_menu_items)::int menu_overrides, (select count(*) from branch_hours)::int hours`);
console.log('branches', JSON.stringify(b));
console.log('trial', JSON.stringify(tb), 'left', JSON.stringify(left));
