import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
const rows = await sql`select id, table_id from reservations`;
for (const r of rows) { await sql`delete from reservations where id=${r.id}`; if (r.table_id) await sql`update dining_tables set status='free' where id=${r.table_id}`; }
console.log(JSON.stringify({removed: rows.length, left: (await sql`select count(*)::int n from reservations`)[0].n}));
