import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
await sql("delete from coupon_redemptions", []);
await sql("delete from coupons", []);
await sql("delete from gift_card_transactions", []);
await sql("delete from gift_cards", []);
await sql("delete from loyalty_transactions", []);
await sql("delete from loyalty_accounts", []);
const tb = await sql("select round(sum(debit),2) d, round(sum(credit),2) c from journal_lines", []);
const left = await sql(`select (select count(*) from coupons)::int coupons, (select count(*) from gift_cards)::int gifts,
  (select count(*) from loyalty_accounts)::int accounts, (select count(*) from orders where status not in ('paid','cancelled'))::int live_orders`, []);
console.log('trial', JSON.stringify(tb[0]), 'left', JSON.stringify(left[0]));
