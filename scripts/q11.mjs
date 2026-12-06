import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
const cols = await sql(`select table_name, column_name from information_schema.columns where table_schema='public' and column_name in ('order_id','delivery_id','driver_id','staff_id') order by table_name`, []);
console.log(cols.map(x=>x.table_name+'.'+x.column_name).join('\n'));
