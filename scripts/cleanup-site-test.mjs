import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
await sql("delete from campaign_sends", []);
await sql("delete from notifications where kind = 'campaign'", []);
await sql("delete from campaigns", []);
await sql("delete from banners", []);
for (const k of ['hero_title', 'hero_subtitle', 'seo_title', 'seo_description', 'seo_keywords']) {
  await sql("delete from settings where key = $1", [k]);
}
const left = await sql(`select (select count(*) from banners)::int banners, (select count(*) from campaigns)::int campaigns,
  (select count(*) from notifications)::int notices, (select count(*) from settings where key like 'seo%' or key like 'hero%')::int copy`, []);
const tb = await sql("select round(sum(debit),2) d, round(sum(credit),2) c from journal_lines", []);
console.log('left', JSON.stringify(left[0]), 'trial', JSON.stringify(tb[0]));
