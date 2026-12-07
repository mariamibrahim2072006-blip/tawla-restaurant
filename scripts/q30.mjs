import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
const r = await sql("select accepts_marketing, count(*)::int n from customers where deleted_at is null group by 1", []);
console.log(JSON.stringify(r));
const d = await sql("select column_default, is_nullable from information_schema.columns where table_name='customers' and column_name='accepts_marketing'", []);
console.log(JSON.stringify(d));
