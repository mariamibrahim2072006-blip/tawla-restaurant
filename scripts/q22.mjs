import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
const c = await sql("select id, name, phone, email, birthday, tags from customers order by id", []);
console.log(JSON.stringify(c));
const p = await sql("select customer_phone, count(*)::int n, sum(total)::numeric(10,2) t from orders where customer_phone is not null and status='paid' group by 1 order by n desc limit 10", []);
console.log(JSON.stringify(p));
const m = await sql("select count(distinct customer_phone)::int phones from orders where customer_phone is not null", []);
console.log(JSON.stringify(m));
