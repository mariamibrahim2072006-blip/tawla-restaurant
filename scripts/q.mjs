import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
const q = async (label, s) => console.log(label, JSON.stringify(await sql(s, [])));
await q('branches', 'select id, name, code from branches order by id');
await q('ingredients', 'select count(*)::int n, count(max_qty)::int with_max from ingredients');
await q('batches', 'select count(*)::int n, coalesce(sum(qty),0) q from inventory_batches');
await q('movements', 'select reason, count(*)::int n from stock_movements group by 1 order by 2 desc');
