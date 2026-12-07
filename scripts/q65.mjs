import fs from 'node:fs';
import { neon } from '@neondatabase/serverless';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
const rows = await sql`select bs.ingredient_id, i.name, bs.qty from branch_stock bs join ingredients i on i.id=bs.ingredient_id
  where bs.ingredient_id in (select ingredient_id from recipes where item_id = 13) order by 1`;
console.log(JSON.stringify(rows));
