import fs from 'node:fs';
import { neon } from '@neondatabase/serverless';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
const del = await sql`delete from promotions where id = 3 and note like 'مقترح من تحليل البيانات%' returning id, name`;
const left = await sql`select id, name, active from promotions order by id`;
console.log(JSON.stringify({ deleted: del, remaining: left }));
