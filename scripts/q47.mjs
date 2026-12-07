import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
const r = await sql("select id, code, status, total, created_at, customer_name from orders where status not in ('paid','cancelled')", []);
console.log(JSON.stringify(r));
