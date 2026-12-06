import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
const q = async (label, s) => { try { console.log(label, JSON.stringify(await sql(s, []))); } catch(e){ console.log(label,'ERR',e.message); } };
await q('je', "select id, code, source, ref_type, ref_id, memo from journal_entries where ref_id in (108,109)");
await q('jlcols', "select column_name from information_schema.columns where table_name='journal_lines'");
await q('moves', "select id, ingredient_id, delta, reason from stock_movements where order_id in (108,109) order by id");
