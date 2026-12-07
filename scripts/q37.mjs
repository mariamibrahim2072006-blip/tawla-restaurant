import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
const cols = await sql(`select table_name, column_name, data_type from information_schema.columns
 where table_name in ('orders','order_items','payments','customers','coupons','loyalty_accounts','loyalty_transactions','settings','system_settings')
 order by table_name, ordinal_position`, []);
const byT = {};
for (const c of cols) (byT[c.table_name] ||= []).push(c.column_name);
console.log(JSON.stringify(byT, null, 1));
