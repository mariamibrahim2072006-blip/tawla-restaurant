import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
await sql("delete from customers where phone = '01055554444'", []);
await sql("update customers set email = null, tags = '{}' where phone = '01003844973'", []);
const c = await sql("select count(*)::int n from customers where deleted_at is null", []);
const t = await sql("select count(*)::int n from customers where email is not null or array_length(tags,1) is not null", []);
console.log('customers', c[0].n, 'with test edits', t[0].n);
