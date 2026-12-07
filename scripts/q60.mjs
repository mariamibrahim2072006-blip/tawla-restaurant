import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
const cols = await sql(`select table_name, column_name from information_schema.columns
 where table_name in ('recipes','ingredients','menu_items','stock_movements','branch_stock','shifts','employees')
 order by table_name, ordinal_position`, []);
const by = {};
for (const c of cols) (by[c.table_name] ||= []).push(c.column_name);
console.log(JSON.stringify(by, null, 1));
const counts = await sql(`select (select count(*) from orders where status='paid')::int paid,
 (select count(*) from ingredients)::int ing, (select count(*) from recipes)::int rec,
 (select count(*) from menu_items where active)::int items`, []);
console.log(JSON.stringify(counts[0]));
