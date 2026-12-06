import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
for (const t of ['customers','reviews','support_tickets','ticket_messages','campaigns','loyalty_accounts','notifications','addresses']) {
  const c = await sql("select column_name, data_type from information_schema.columns where table_name = $1 order by ordinal_position", [t]);
  console.log('==', t, c.map(x=>x.column_name).join(','));
  const n = await sql(`select count(*)::int n from ${t}`, []);
  console.log('   rows', n[0].n);
}
