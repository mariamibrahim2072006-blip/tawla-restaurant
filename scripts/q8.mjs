import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
const rows = await sql("select column_name from information_schema.columns where table_name='employees' order by ordinal_position", []);
console.log(rows.map(r=>r.column_name).join(', '));
const docs = await sql("select * from employee_documents limit 2", []);
console.log(JSON.stringify(docs));
