import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
const cols = await sql`select column_name, data_type from information_schema.columns where table_name='journal_entries'`;
console.log(JSON.stringify(cols));
console.log(JSON.stringify(await sql`select id, ref_type, ref_id, memo from journal_entries order by id desc limit 6`));
const rows = await sql`select je.id, je.ref_id, (select round(sum(debit),2) from journal_lines l where l.entry_id=je.id) d from journal_entries je where je.ref_id::text in ('126','127','128','129','130','131','132')`;
console.log('leftover entries', JSON.stringify(rows));
for (const r of rows) { await sql`delete from journal_lines where entry_id=${r.id}`; await sql`delete from journal_entries where id=${r.id}`; }
const [tb] = await sql`select round(sum(debit),2) d, round(sum(credit),2) c from journal_lines`;
console.log('trial', JSON.stringify(tb));
