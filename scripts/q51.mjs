import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
const r = await sql(`select table_name from information_schema.tables where table_name in ('categories','menu_items')`, []);
console.log(JSON.stringify(r));
const c = await sql(`select column_name from information_schema.columns where table_name='menu_items' order by ordinal_position`, []);
console.log(JSON.stringify(c.map(x=>x.column_name)));
