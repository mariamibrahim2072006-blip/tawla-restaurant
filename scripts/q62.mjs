import fs from 'node:fs';
import { neon } from '@neondatabase/serverless';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
for (const t of ['branches','users','employees','delivery_zones','orders','menu_items','settings','shifts']) {
  const cols = await sql`select column_name, data_type from information_schema.columns where table_name = ${t} order by ordinal_position`;
  console.log(t + ': ' + cols.map(c => c.column_name).join(', '));
}
const b = await sql`select id, name, code, city, tax_rate, service_rate, active from branches order by id`;
console.log('branches rows:', JSON.stringify(b));
const [o] = await sql`select count(*)::int n, count(distinct branch_id)::int b from orders`;
const [u] = await sql`select count(*)::int n from users`;
console.log('orders', o, 'users', u.n);
