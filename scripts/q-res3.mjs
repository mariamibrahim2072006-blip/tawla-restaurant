import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
console.log(JSON.stringify(await sql`select conname, pg_get_constraintdef(oid) def from pg_constraint where conrelid='reservations'::regclass`));
