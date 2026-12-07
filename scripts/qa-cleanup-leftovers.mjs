import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
const orders = await sql`select id, branch_id from orders where customer_name like 'QA%' or id between 126 and 140`;
for (const o of orders) {
  const b = Number(o.branch_id || 1);
  const moves = await sql`select ingredient_id, delta from stock_movements where order_id = ${o.id}`;
  for (const m of moves) await sql`update branch_stock set qty = qty - ${Number(m.delta)} where branch_id = ${b} and ingredient_id = ${m.ingredient_id}`;
  const ings = [...new Set(moves.map((m) => Number(m.ingredient_id)))];
  if (ings.length) await sql`update ingredients i set qty = (select coalesce(sum(bs.qty),0) from branch_stock bs where bs.ingredient_id=i.id) where i.id = any(${ings}::int[])`;
  for (const t of ['journal_lines where entry_id in (select id from journal_entries where ref_type=\'order\' and ref_id=' + o.id + ')',
    'journal_entries where ref_type=\'order\' and ref_id=' + o.id, 'refunds where order_id=' + o.id, 'payments where order_id=' + o.id,
    'financial_transactions where ref_type=\'order\' and ref_id=' + o.id, 'stock_movements where order_id=' + o.id,
    'order_status_history where order_id=' + o.id, 'deliveries where order_id=' + o.id, 'coupon_redemptions where order_id=' + o.id,
    'promotion_uses where order_id=' + o.id, 'order_items where order_id=' + o.id, 'orders where id=' + o.id]) {
    try { await sql(`delete from ${t}`); } catch (e) { console.log('skip', t, e.message); }
  }
}
await sql`delete from customers where phone like '0111%' or name like 'QA%'`;
await sql`delete from drivers where name like 'QA%'`;
await sql`delete from staff where name like 'QA %'`;
await sql`delete from users where name like 'QA %'`;
// One-time reconcile: the branch stock table is the truth; ingredients.qty mirrors its sum.
await sql`update ingredients i set qty = (select coalesce(sum(bs.qty),0) from branch_stock bs where bs.ingredient_id = i.id)`;
const [tb] = await sql`select round(sum(debit),2) d, round(sum(credit),2) c from journal_lines`;
const [drift] = await sql`select count(*)::int n from ingredients i where round(i.qty,3) <> round((select coalesce(sum(bs.qty),0) from branch_stock bs where bs.ingredient_id=i.id),3)`;
const [cnt] = await sql`select (select count(*)::int from orders) o, (select count(*)::int from orders where status='paid') p, (select count(*)::int from staff) s`;
console.log(JSON.stringify({ removed: orders.length, trial: tb, drift: drift.n, counts: cnt }));
