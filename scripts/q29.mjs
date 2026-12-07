import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
const c = await sql("select conname, pg_get_constraintdef(oid) def from pg_constraint where conrelid = 'campaigns'::regclass and contype = 'c'", []);
console.log(JSON.stringify(c));
const ch = await sql("select column_name, data_type from information_schema.columns where table_name='campaigns'", []);
console.log(JSON.stringify(ch.map(x=>x.column_name)));
