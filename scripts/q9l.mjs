import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
await sql("delete from journal_lines where entry_id in (select id from journal_entries where source='closing')", []);
await sql("update daily_closings set journal_entry_id = null", []);
await sql("delete from journal_entries where source='closing'", []);
await sql("delete from daily_closings", []);
const chk = await sql("select (select count(*) from daily_closings) c, (select count(*) from journal_entries) e, (select coalesce(sum(debit),0) from journal_lines) d, (select coalesce(sum(credit),0) from journal_lines) cr", []);
console.log('after', JSON.stringify(chk));
