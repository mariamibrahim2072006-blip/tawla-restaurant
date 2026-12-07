import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
const cols = async (t) => (await sql(`select column_name, is_nullable from information_schema.columns where table_name=$1 order by ordinal_position`,[t])).map(c=>c.column_name).join(',');
console.log('order_status_history:', await cols('order_status_history'));
console.log('history rows for 128:', JSON.stringify(await sql`select * from order_status_history where order_id=128`));
console.log('journal for 128:', JSON.stringify(await sql`select je.id, je.ref_type, je.ref_id, je.memo, (select round(sum(debit),2) from journal_lines l where l.entry_id=je.id) d from journal_entries je where je.ref_id in ('128','129') `));
console.log('attempts today:', JSON.stringify(await sql`select count(*)::int n, max(created_at) from login_attempts where ok=false`));
console.log('order 128 total:', JSON.stringify(await sql`select id,total,subtotal,service,tax from orders where id=128`));
