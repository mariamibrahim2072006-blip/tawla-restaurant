import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
console.log(JSON.stringify(await sql("select id,name,cost from menu_items order by id limit 5", [])));
console.log(JSON.stringify(await sql("select item_id, sum(qty) q, count(*) n from recipes group by 1 order by 1 limit 5", [])));
console.log(JSON.stringify(await sql("select mi.id, coalesce(mi.cost, (select sum(r.qty*i.cost_per_unit) from recipes r join ingredients i on i.id=r.ingredient_id where r.item_id=mi.id),0) c from menu_items mi order by id limit 5", [])));
