import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
try {
  const rows = await sql("select b.id, b.remaining from inventory_batches b join ingredients i on i.id=b.ingredient_id where i.name = 'سكر' and coalesce(b.remaining,0) > 0 order by b.id limit 1", []);
  console.log('pick', JSON.stringify(rows));
  const id = rows[0]?.id;
  if (id) {
    const upd = await sql("update inventory_batches set expires_on = current_date - 2 where id = $1 returning id, remaining, expires_on", [id]);
    console.log('updated', JSON.stringify(upd));
  }
} catch (e) { console.log('ERR', e.message); }
