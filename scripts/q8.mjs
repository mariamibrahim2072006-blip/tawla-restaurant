import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon', 'utf8').trim());
const rows = await sql(`select o.id, o.code, o.status, t.label as table_label
  from orders o left join dining_tables t on t.id = o.table_id
  where o.status in ('open','preparing','ready','served')
  order by o.created_at desc limit 60`, []);
console.log('rows', rows.length, JSON.stringify(rows));
