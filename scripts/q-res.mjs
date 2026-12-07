import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
console.log((await sql`select column_name, data_type, is_nullable from information_schema.columns where table_name='reservations' order by ordinal_position`).map(c=>`${c.column_name}:${c.data_type}${c.is_nullable==='NO'?'!':''}`).join(', '));
console.log('rows', JSON.stringify(await sql`select count(*)::int n from reservations`));
console.log('tables', JSON.stringify(await sql`select id,label,zone,seats,branch_id from dining_tables order by id limit 4`));
