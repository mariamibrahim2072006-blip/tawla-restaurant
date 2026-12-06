import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
const r = await sql("select date(created_at) d, count(*)::int n, sum(total)::numeric(12,2) t from orders where status='paid' group by 1 order by 1", []);
console.log(JSON.stringify(r));
const j = await sql("select count(*)::int n, sum(debit)::numeric(12,2) d from journal_lines", []);
console.log('journal lines', JSON.stringify(j[0]));
