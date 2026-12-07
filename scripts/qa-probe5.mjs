import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
for (const id of [125,126]) { await sql`delete from journal_lines where entry_id=${id}`; await sql`delete from journal_entries where id=${id}`; }
const [tb] = await sql`select round(sum(debit),2) d, round(sum(credit),2) c from journal_lines`;
const [c] = await sql`select (select count(*)::int from orders) o,(select count(*)::int from orders where status='paid') p,(select count(*)::int from refunds) r`;
console.log(JSON.stringify({trial: tb, counts: c}));
