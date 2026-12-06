import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
for (const t of ['reservations','deliveries','dining_tables','order_status_history','attendance','shifts','employee_shifts']) {
  const r = await sql("select column_name from information_schema.columns where table_name=$1 order by ordinal_position", [t]);
  console.log(t, r.map(x=>x.column_name).join(','));
}
const s = await sql("select status, count(*) from reservations group by 1", []);
console.log('res statuses', JSON.stringify(s));
const d = await sql("select status, count(*) from deliveries group by 1", []);
console.log('del statuses', JSON.stringify(d));
