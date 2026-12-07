import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
const delStaff = await sql("delete from staff where name = 'اختبار مؤقت' returning id");
const delUsers = await sql("delete from users where name = 'اختبار مؤقت' returning id");
const delOver = await sql("delete from role_permission_overrides where role = 'cashier' returning permission");
const [flags] = await sql("select key, enabled from feature_flags where key = 'storefront.ordering'");
const [tb] = await sql("select round(sum(debit),2) d, round(sum(credit),2) c from journal_lines");
const [left] = await sql(`select (select count(*) from staff)::int staff,
  (select count(*) from users)::int users, (select count(*) from orders where status='paid')::int paid,
  (select count(*) from api_events)::int api_events, (select count(*) from system_snapshots)::int snapshots`);
console.log(JSON.stringify({ delStaff, delUsers, overrides_removed: delOver.length, flag: flags, trial: tb, left }));
