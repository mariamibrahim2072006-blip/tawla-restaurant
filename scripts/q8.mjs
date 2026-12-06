import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon', 'utf8').trim());
const a = await sql("select column_name from information_schema.columns where table_name='orders' order by ordinal_position", []);
console.log('orders:', a.map(r => r.column_name).join(', '));
