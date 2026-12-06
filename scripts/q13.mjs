import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
const q = async (label, s) => { try { console.log(label, JSON.stringify(await sql(s, []))); } catch(e){ console.log(label,'ERR',e.message); } };
await q('orders', "select id, code, status, type, total, created_at from orders where id in (108,109)");
await q('moves', "select id, ingredient_id, delta, reason, branch_id from stock_movements where order_id in (108,109) order by id");
await q('journal', "select id, entry_no, ref_type, ref_id, description from journal_entries where ref_type is not null and ref_id in (108,109)");
await q('journalcols', "select column_name from information_schema.columns where table_name='journal_entries'");
await q('branchstock', "select * from branch_stock where ingredient_id in (select ingredient_id from stock_movements where order_id in (108,109))");
