import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
const r = await sql(`select conrelid::regclass::text t, pg_get_constraintdef(oid) def from pg_constraint
 where conrelid in ('payments'::regclass,'coupons'::regclass,'loyalty_transactions'::regclass) and contype='c'`, []);
console.log(JSON.stringify(r, null, 1));
