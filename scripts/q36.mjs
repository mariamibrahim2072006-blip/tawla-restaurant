import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
const b = await sql("select round(sum(debit),2) d, round(sum(credit),2) c from journal_lines", []);
console.log('trial', JSON.stringify(b[0]));
const o = await fetch('https://tawla-restaurant.vercel.app/api/public/offers').then(r=>r.json());
console.log('offers', JSON.stringify(o));
const cnt = await sql("select (select count(*) from orders where status not in ('cancelled'))::int open_orders, (select count(*) from customers)::int customers", []);
console.log(JSON.stringify(cnt[0]));
