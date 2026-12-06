import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
const ords = await sql("select id, code from orders where customer_name like '%تجربة التوصيل%' or notes like '%تجربة نظام التوصيل%'", []);
console.log('orders', JSON.stringify(ords));
for (const o of ords) {
  await sql("delete from deliveries where order_id = $1", [o.id]);
  await sql("delete from payments where order_id = $1", [o.id]);
  await sql("delete from financial_transactions where ref_type='order' and ref_id=$1", [o.id]);
  await sql("delete from journal_lines where entry_id in (select id from journal_entries where source='sale' and ref_type='order' and ref_id=$1)", [o.id]);
  await sql("delete from journal_entries where source='sale' and ref_type='order' and ref_id=$1", [o.id]);
  await sql("delete from order_status_history where order_id = $1", [o.id]);
  await sql("delete from order_items where order_id = $1", [o.id]);
  await sql("delete from orders where id = $1", [o.id]);
  console.log('deleted order', o.id, o.code);
}
const chk = await sql("select (select count(*) from deliveries) dl, (select count(*) from orders) o, (select count(*) from journal_entries) e, (select coalesce(sum(debit),0) from journal_lines) d, (select coalesce(sum(credit),0) from journal_lines) c", []);
console.log('after', JSON.stringify(chk));
