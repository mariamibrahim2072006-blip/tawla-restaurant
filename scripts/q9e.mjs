import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon','utf8').trim());
for (const t of ['financial_transactions','refunds','payments']) {
  const r = await sql("select column_name, data_type, is_nullable from information_schema.columns where table_name=$1 order by ordinal_position", [t]);
  console.log(t, JSON.stringify(r));
}
const c = await sql("select count(*) as n from payments", []);
console.log('payments rows', JSON.stringify(c));
