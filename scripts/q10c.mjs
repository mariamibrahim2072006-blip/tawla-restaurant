import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
console.log(JSON.stringify(await sql("select id,name,user_id from drivers", [])));
console.log(JSON.stringify(await sql("select id,name,role from users where name like '%محمود%'", [])));
