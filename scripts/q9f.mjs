import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
for (const t of ['ingredients','branch_stock']) {
  const r = await sql("select column_name, data_type from information_schema.columns where table_name=$1 order by ordinal_position", [t]);
  console.log(t, JSON.stringify(r));
}
const v = await sql("select coalesce(sum(bs.qty * i.cost_per_unit),0) as v, count(*) as n from branch_stock bs join ingredients i on i.id = bs.ingredient_id", []);
console.log('branch stock value', JSON.stringify(v));
const v2 = await sql("select coalesce(sum(i.stock * i.cost_per_unit),0) as v from ingredients i", []).catch(e=>[{e:e.message}]);
console.log('ing stock value', JSON.stringify(v2));
