import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const url = fs.readFileSync('/downloads/.secrets/neon', 'utf8').trim();
const sql = neon(url);
const rows = await sql("select e.id, e.journal_entry_id, e.note from expenses e where e.note like '%تجربة نظام المحاسبة%'", []);
console.log('found', JSON.stringify(rows));
for (const r of rows) {
  const je = r.journal_entry_id;
  if (je) {
    await sql("delete from journal_lines where entry_id = $1", [je]);
    await sql("delete from journal_entries where id = $1", [je]);
  }
  await sql("delete from expenses where id = $1", [r.id]);
  console.log('deleted expense', r.id, 'entry', je);
}
const chk = await sql("select (select count(*) from expenses) as exp, (select count(*) from journal_entries) as entries, (select coalesce(sum(debit),0) from journal_lines) as d, (select coalesce(sum(credit),0) from journal_lines) as c", []);
console.log('after', JSON.stringify(chk));
