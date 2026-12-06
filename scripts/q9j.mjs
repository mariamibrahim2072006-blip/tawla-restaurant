import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
const refs = await sql("select id, journal_entry_id, order_id from refunds where reason like '%تجربة%'", []);
console.log('refunds', JSON.stringify(refs));
for (const r of refs) {
  if (r.journal_entry_id) {
    await sql("delete from journal_lines where entry_id = $1", [r.journal_entry_id]);
    await sql("delete from journal_entries where id = $1", [r.journal_entry_id]);
  }
  await sql("delete from financial_transactions where ref_type='refund' and ref_id=$1", [r.id]);
  await sql("delete from refunds where id = $1", [r.id]);
}
await sql("delete from payments where order_id = 105", []);
const chk = await sql("select (select count(*) from refunds) r, (select count(*) from payments) p, (select count(*) from daily_closings) c, (select coalesce(sum(debit),0) from journal_lines) d, (select coalesce(sum(credit),0) from journal_lines) cr", []);
console.log('after', JSON.stringify(chk));
