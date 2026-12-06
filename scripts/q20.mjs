import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
const t = await sql("select table_name from information_schema.tables where table_schema='public' order by 1", []);
console.log(t.map(x=>x.table_name).join(' '));
