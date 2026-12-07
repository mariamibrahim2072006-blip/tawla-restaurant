import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
for (const id of [118]) {
  const moves = await sql("select ingredient_id, delta from stock_movements where order_id = $1", [id]);
  for (const m of moves) await sql("update branch_stock set qty = qty + $1 where branch_id = 1 and ingredient_id = $2", [Math.abs(Number(m.delta)), m.ingredient_id]);
  await sql("delete from stock_movements where order_id = $1", [id]);
  await sql("delete from order_items where order_id = $1", [id]);
  await sql("delete from orders where id = $1", [id]);
}
await sql("delete from coupon_redemptions", []);
await sql("delete from coupons", []);
await sql("delete from customers where phone = '01011112222'", []);
const tb = await sql("select round(sum(debit),2) d, round(sum(credit),2) c from journal_lines", []);
const left = await sql(`select (select count(*) from orders where status not in ('paid','cancelled'))::int live,
 (select count(*) from coupons)::int coupons, (select count(*) from customers)::int customers`, []);
console.log('trial', JSON.stringify(tb[0]), JSON.stringify(left[0]));
