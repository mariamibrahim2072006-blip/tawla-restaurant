import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
const c = await sql("select id, name, channel, audience_key, status, recipients from campaigns order by id", []);
console.log(JSON.stringify(c));
const s = await sql("select campaign_id, count(*)::int n from campaign_sends group by 1", []);
console.log(JSON.stringify(s));
