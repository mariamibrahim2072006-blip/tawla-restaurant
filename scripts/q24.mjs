import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
const c = await sql("select conname, pg_get_constraintdef(oid) def from pg_constraint where conrelid = 'support_tickets'::regclass and contype = 'c'", []);
console.log(JSON.stringify(c, null, 1));
