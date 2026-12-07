import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
const r = await sql(`select conname from pg_constraint where conrelid='payments'::regclass and contype='c'`, []);
console.log(JSON.stringify(r));
