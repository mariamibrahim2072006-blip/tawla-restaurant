import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
const r = await sql("select id, code, customer_name, total, payment_method, paid_at from orders where status='paid' order by paid_at desc limit 8", []);
console.log(JSON.stringify(r));
