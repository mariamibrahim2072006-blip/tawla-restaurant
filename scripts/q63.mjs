import fs from 'node:fs';
import { neon } from '@neondatabase/serverless';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
const st = await sql`select id, name, role, active from staff order by id`;
const us = await sql`select id, name, role, status from users order by id`;
console.log('staff', JSON.stringify(st));
console.log('users', JSON.stringify(us));
