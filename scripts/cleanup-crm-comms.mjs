import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
const phones = ['01077774444'];
const orders = await sql("select id from orders where customer_phone = any($1::text[])", [phones]);
for (const o of orders) {
  const id = o.id;
  const moves = await sql("select ingredient_id, delta from stock_movements where order_id = $1", [id]);
  for (const m of moves) await sql("update branch_stock set qty = qty + $1 where branch_id = 1 and ingredient_id = $2", [Math.abs(Number(m.delta)), m.ingredient_id]);
  const je = await sql("select id from journal_entries where ref_type = 'order' and ref_id = $1", [id]);
  for (const e of je) { await sql("delete from journal_lines where entry_id = $1", [e.id]); await sql("delete from journal_entries where id = $1", [e.id]); }
  for (const t of ['payments','stock_movements','order_status_history','order_items','deliveries','loyalty_transactions']) await sql(`delete from ${t} where order_id = $1`, [id]);
  await sql("delete from orders where id = $1", [id]);
  console.log('removed order', id);
}
const cust = await sql("select id from customers where phone = any($1::text[])", [phones]);
for (const c of cust) {
  const tks = await sql("select id from support_tickets where customer_id = $1", [c.id]);
  for (const t of tks) { await sql("delete from ticket_messages where ticket_id = $1", [t.id]); await sql("delete from support_tickets where id = $1", [t.id]); }
  await sql("delete from reviews where customer_id = $1", [c.id]);
  await sql("delete from notifications where customer_id = $1", [c.id]);
  await sql("delete from loyalty_accounts where customer_id = $1", [c.id]);
  await sql("delete from customers where id = $1", [c.id]);
}
const left = await sql("select (select count(*) from reviews)::int r, (select count(*) from support_tickets)::int t, (select count(*) from ticket_messages)::int m, (select count(*) from notifications)::int n, (select count(*) from customers where deleted_at is null)::int c, (select count(*) from orders where status not in ('paid','cancelled'))::int live", []);
console.log('remaining', JSON.stringify(left[0]));
