import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
await sql("delete from order_items where order_id = 116", []);
await sql("delete from stock_movements where order_id = 116", []);
await sql("delete from orders where id = 116", []);
const r = await sql("select count(*)::int n from orders where status not in ('paid','cancelled')", []);
console.log('live orders', JSON.stringify(r[0]));
