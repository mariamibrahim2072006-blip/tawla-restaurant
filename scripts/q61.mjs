import fs from 'node:fs';
import { neon } from '@neondatabase/serverless';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
const [sched] = await sql`select count(*)::int n from campaigns where status='scheduled' and scheduled_at <= now()`;
const [bday] = await sql`select count(*)::int n from loyalty_accounts a join customers c on c.id=a.customer_id
  where c.birthday is not null and c.deleted_at is null and extract(month from c.birthday)=extract(month from (now() at time zone 'Africa/Cairo'))
  and (a.birthday_year is null or a.birthday_year <> extract(year from (now() at time zone 'Africa/Cairo'))::int)`;
const [w] = await sql`select count(*)::int n, coalesce(sum(cost),0) v from waste_logs`;
console.log(JSON.stringify({due_scheduled_campaigns: sched.n, birthday_pending: bday.n, waste_logs: w}));
