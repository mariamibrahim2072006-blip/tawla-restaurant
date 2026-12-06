import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());

// test customers created by the test orders, removed so the book is her real customers only
const testPhones = ['01099887711', '01099887700', '01099887701', '01099887702', '01000000999', '01000000711'];
for (const p of testPhones) {
  await sql("delete from loyalty_accounts where customer_id in (select id from customers where phone = $1)", [p]);
  await sql("delete from reviews where customer_id in (select id from customers where phone = $1)", [p]);
  await sql("delete from support_tickets where customer_id in (select id from customers where phone = $1)", [p]);
  await sql("delete from customers where phone = $1", [p]);
}

// every phone that ever placed a paid order belongs in the book, with its most recent name
const missing = await sql(`
  select distinct on (o.customer_phone) o.customer_phone as phone, o.customer_name as name
  from orders o
  where o.customer_phone is not null and o.status = 'paid'
    and not exists (select 1 from customers c where c.phone = o.customer_phone)
  order by o.customer_phone, o.created_at desc`, []);
for (const m of missing) {
  await sql("insert into customers (org_id, name, phone) values ((select id from orgs order by id limit 1), $1, $2)", [String(m.name || 'عميل').slice(0, 80), m.phone]);
}
console.log('removed test customers', testPhones.length, 'backfilled', missing.length);
const all = await sql("select count(*)::int n from customers where deleted_at is null", []);
console.log('customers now', all[0].n);
