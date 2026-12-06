import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
const sql = neon(fs.readFileSync('/downloads/.secrets/neon', 'utf8').trim());
for (const n of ['financial_transactions', 'refunds', 'supplier_invoices', 'supplier_payments', 'waste_logs', 'purchase_orders', 'expenses']) {
  const c = await sql('select column_name from information_schema.columns where table_name=$1 order by ordinal_position', [n]);
  console.log('==', n, c.map((r) => r.column_name).join(', '));
}
console.log('expenses rows', JSON.stringify(await sql('select count(*)::int n from expenses', [])));
console.log('fin_trans rows', JSON.stringify(await sql('select count(*)::int n from financial_transactions', [])));
console.log('sample fin', JSON.stringify(await sql('select * from financial_transactions limit 3', [])));
