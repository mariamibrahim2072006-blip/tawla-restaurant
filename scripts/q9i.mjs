import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
const r = await sql("select conname, pg_get_constraintdef(oid) def from pg_constraint where conrelid='payments'::regclass and contype='c'", []);
console.log(JSON.stringify(r, null, 1));
const r2 = await sql("select conname, pg_get_constraintdef(oid) def from pg_constraint where conrelid='refunds'::regclass and contype='c'", []);
console.log(JSON.stringify(r2, null, 1));
