import fs from 'node:fs';
import { neon } from '@neondatabase/serverless';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
console.log(JSON.stringify(await sql`select key, enabled, updated_at from feature_flags order by key`));
