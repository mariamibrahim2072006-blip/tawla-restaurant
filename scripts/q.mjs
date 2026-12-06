import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
console.log('users', JSON.stringify(await sql('select id, name, role from users order by id', [])));
console.log('staff', JSON.stringify(await sql('select id, name, role, active from staff order by id', [])));
