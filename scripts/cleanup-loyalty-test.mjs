import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());

for (const id of [115, 117]) {
  const moves = await sql("select ingredient_id, delta from stock_movements where order_id = $1", [id]);
  for (const m of moves) await sql("update branch_stock set qty = qty + $1 where branch_id = 1 and ingredient_id = $2", [Math.abs(Number(m.delta)), m.ingredient_id]);
  const je = await sql("select id from journal_entries where ref_type = 'order' and ref_id = $1", [id]);
  for (const e of je) { await sql("delete from journal_lines where entry_id = $1", [e.id]); await sql("delete from journal_entries where id = $1", [e.id]); }
  await sql("delete from payments where order_id = $1", [id]);
  await sql("delete from financial_transactions where ref_type = 'order' and ref_id = $1", [id]);
  await sql("delete from gift_card_transactions where order_id = $1", [id]);
  await sql("delete from coupon_redemptions where order_id = $1", [id]);
  await sql("delete from stock_movements where order_id = $1", [id]);
  await sql("delete from order_status_history where order_id = $1", [id]);
  await sql("delete from order_items where order_id = $1", [id]);
  await sql("delete from loyalty_transactions where order_id = $1", [id]);
  await sql("delete from orders where id = $1", [id]);
  console.log('removed order', id, 'moves', moves.length, 'journal', je.length);
}

await sql("delete from coupon_redemptions", []);
await sql("delete from coupons", []);
await sql("delete from gift_card_transactions", []);
await sql("delete from gift_cards", []);
await sql("delete from loyalty_transactions", []);
await sql("delete from loyalty_accounts", []);
await sql("delete from customers where phone = '01000000999'", []);

const tb = await sql("select round(sum(debit),2) d, round(sum(credit),2) c from journal_lines", []);
const left = await sql(`select (select count(*) from coupons)::int coupons, (select count(*) from gift_cards)::int gifts,
  (select count(*) from loyalty_accounts)::int accounts, (select count(*) from loyalty_transactions)::int txns,
  (select count(*) from orders where id in (115,117))::int orders`, []);
console.log('trial', JSON.stringify(tb[0]), 'left', JSON.stringify(left[0]));
