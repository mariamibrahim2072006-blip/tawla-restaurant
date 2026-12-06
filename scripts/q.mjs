import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
const q = async (l, s) => console.log(l, JSON.stringify(await sql(s, [])));
await q('branch_stock', 'select branch_id, count(*)::int n, coalesce(sum(qty),0) q from branch_stock group by 1 order by 1');
await q('totals', 'select (select coalesce(sum(qty),0) from ingredients) ing_total, (select coalesce(sum(qty),0) from branch_stock) bs_total');
await q('value', 'select (select coalesce(sum(qty*cost_per_unit),0) from ingredients) stock_value, (select coalesce(sum(remaining*unit_cost),0) from inventory_batches) batch_value, (select count(*)::int from inventory_batches) layers');
