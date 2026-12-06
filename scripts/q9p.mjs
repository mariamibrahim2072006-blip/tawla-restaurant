import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
for (const t of ['menu_items','categories','order_items','staff','branches']) {
  const r = await sql("select column_name from information_schema.columns where table_name=$1 order by ordinal_position", [t]);
  console.log(t, r.map(x=>x.column_name).join(','));
}
const a = await sql("select count(*) n, count(kitchen_started_at) s, count(kitchen_ready_at) r from orders where status='paid'", []);
console.log('kitchen ts', JSON.stringify(a));
const b = await sql("select count(*) n from orders where status='cancelled'", []);
console.log('cancelled', JSON.stringify(b));
const c = await sql("select count(*) n from orders where type='dine_in' and status='paid'", []);
console.log('dine_in paid', JSON.stringify(c));
