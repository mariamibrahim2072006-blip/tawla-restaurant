import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
const q = async (l, s) => { try { console.log(l, JSON.stringify(await sql(s, []))); } catch(e){ console.log(l,'ERR',e.message); } };
await q('live', "select id, code, status, type, total, customer_name, created_at from orders where status not in ('paid','cancelled') order by id");
await q('byStatus', "select status, count(*)::int n, sum(total)::numeric(12,2) t from orders group by 1 order by 1");
await q('recent', "select id, code, status, type, total, created_at from orders order by id desc limit 12");
