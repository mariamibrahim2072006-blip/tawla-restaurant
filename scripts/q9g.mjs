import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
const r = await sql("select conname, pg_get_constraintdef(oid) as def from pg_constraint where conrelid='journal_entries'::regclass", []);
console.log(JSON.stringify(r, null, 1));
